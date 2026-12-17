import "server-only";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, verifyPassword } from "@/lib/password";
import { ipAllowed, parseAllowList } from "@/lib/ipAllow";
import { clearFailures, lockedMinutes, lockMessage, recordFailure } from "./lockout";
import { SEED_ADMIN_HASH, starterPasswordRefused } from "./defaultCredential";
import { auditAs } from "../audit";
import { LOGIN_REASONS, normaliseStaff, staffRowSql } from "./legacy";
import { ensureStaffProfile } from "@/features/staffv2/profileSync";
import { evaluateGate, requestMeta } from "@/features/staffv2/gate";
import { totpEnabled, verifyTotp } from "@/features/staffv2/totp";

/** Staff sign-in, shared by adminLoginAction and tests. Never throws on a missing STF table. */
export { requestMeta };

export async function recordStaffLogin(uid: number | null, login: string, success: boolean, reason: string) {
  try {
    const { ip, ua } = await requestMeta();
    await exec("INSERT INTO sky_staff_logins (user_id, login, success, reason, ip, user_agent) VALUES (?,?,?,?,?,?)", [uid, login.slice(0, 190), success ? 1 : 0, reason, ip, ua]);
    if (success && uid) await exec("UPDATE sky_staff_profiles SET last_login_at = NOW(), last_login_ip = ? WHERE user_id = ?", [ip, uid]);
    if (!success && uid && reason !== "bad_password" && reason !== "code_required") {
      const u = await one<{ name: string }>("SELECT TRIM(CONCAT(firstname,' ',lastname)) AS name FROM users WHERE id = ?", [uid]);
      await auditAs({ id: uid, name: u?.name, email: login }, { action: "staff.login_blocked", module: "staff", targetType: "staff", targetId: uid, detail: `Sign-in refused: ${LOGIN_REASONS[reason]?.label ?? reason}` });
    }
  } catch {
    /* tables not migrated yet — signing in still works */
  }
}

/** After the password checked out: profile status (suspended / invite not accepted). */
export async function staffLoginGate(uid: number): Promise<{ ok: true } | { ok: false; reason: string; message: string }> {
  try {
    const p = await one<{ status: string }>("SELECT status FROM sky_staff_profiles WHERE user_id = ?", [uid]);
    if (!p || p.status === "active") return { ok: true };
    const reason = p.status === "suspended" ? "suspended" : "invite_pending";
    return { ok: false, reason, message: LOGIN_REASONS[reason]!.message };
  } catch {
    return { ok: true };
  }
}

type Cand = { id: number; firstname: string; lastname: string; email: string; username: string; password: string; user_type: string | null; status: number; is_active: string | null };
export type StaffAuth =
  | { ok: true; user: { id: number; name: string; email: string }; needsRehash: boolean }
  | { ok: false; reason: string; message: string; uid: number | null; needCode?: boolean };

const GENERIC = LOGIN_REASONS.bad_password!.message;
const refuse = (reason: string, uid: number | null, needCode = false): StaffAuth => {
  const r = LOGIN_REASONS[reason] ?? LOGIN_REASONS.bad_password!;
  return { ok: false, reason, message: r.reveal ? r.message : GENERIC, uid, needCode };
};

// A throw-away bcrypt hash (same cost as real ones) so "no such account" takes as long as "wrong password" — no timing hint about which e-mails exist.
let dummy: Promise<string> | null = null;
const dummyHash = () => (dummy ??= hashPassword(`not-a-password-${Math.random()}`));

export async function authenticateStaff(loginIn: string, password: string, code: string, ip: string | null): Promise<StaffAuth> {
  const login = loginIn.trim().toLowerCase().slice(0, 190);
  // 1. Locked? (counted per typed login — existing or not — and per address)
  const wait = await lockedMinutes([["acct", login], ["ip", ip ?? "unknown"]]);
  if (wait > 0) return { ok: false, reason: "locked", message: lockMessage(wait), uid: null };
  // 2. Belt and braces: the proxy already 404s other networks, but the action can be reached on its own too.
  const allow = parseAllowList(process.env.ADMIN_ALLOWED_IPS);
  if (allow.length && !ipAllowed(ip ?? "", allow)) return refuse("network_denied", null);

  const fail = async (r: StaffAuth & { ok: false }) => {
    if (r.reason !== "code_required") {
      await recordFailure("acct", login);
      await recordFailure("ip", ip ?? "unknown");
    }
    return r;
  };
  const cands = await query<Cand>(
    `SELECT u.id, u.firstname, u.lastname, u.email, u.username, u.password, u.user_type, u.status, u.is_active FROM users u
     WHERE ${staffRowSql("u")} AND (LOWER(TRIM(u.email)) = ? OR LOWER(TRIM(u.username)) = ?) ORDER BY u.id LIMIT 5`,
    [login, login],
  );
  if (!cands.length) {
    await verifyPassword(password, await dummyHash()); // same cost as a real check
    return fail(refuse("unknown_user", null) as StaffAuth & { ok: false });
  }
  // The same e-mail can sit on more than one legacy row: take the first whose password matches.
  let chosen: Cand | null = null;
  let needsRehash = false;
  for (const c of cands) {
    if (!normaliseStaff(c).canVerify) continue;
    const v = await verifyPassword(password, c.password);
    if (v.ok) { chosen = c; needsRehash = v.needsRehash; break; }
  }
  if (!chosen) {
    const first = cands[0]!;
    if (!cands.some((c) => normaliseStaff(c).canVerify)) await verifyPassword(password, await dummyHash());
    const k = normaliseStaff(first).hash;
    return fail(refuse(k === "empty" ? "empty_password" : k === "unknown" ? "unsupported_hash" : "bad_password", first.id) as StaffAuth & { ok: false });
  }
  // From here on the password was right, so it is fine to say why a sign-in is refused.
  if (!normaliseStaff(chosen).active) return fail(refuse("inactive", chosen.id) as StaffAuth & { ok: false });
  await ensureStaffProfile(chosen.id);
  const gate = await staffLoginGate(chosen.id);
  if (!gate.ok) return fail(refuse(gate.reason, chosen.id) as StaffAuth & { ok: false });
  // The published starter password: refused outright in production once someone else holds full access (or ADMIN_DISABLE_DEFAULT=1).
  if (chosen.password === SEED_ADMIN_HASH && (await starterPasswordRefused(chosen.id))) return fail(refuse("default_retired", chosen.id) as StaffAuth & { ok: false });
  const g = await evaluateGate(chosen.id, ip).catch(() => null);
  if (g && !g.ok) return fail(refuse(g.reason, chosen.id) as StaffAuth & { ok: false });
  if (await totpEnabled(chosen.id).catch(() => false)) {
    if (!code.trim()) return refuse("code_required", chosen.id, true);
    if (!(await verifyTotp(chosen.id, code))) return fail(refuse("bad_code", chosen.id, true) as StaffAuth & { ok: false });
  }
  await clearFailures("acct", login);
  // First production sign-in on the starter password: make them choose a real one straight away.
  if (env.isProd && chosen.password === SEED_ADMIN_HASH) await exec("UPDATE sky_staff_profiles SET must_reset = 1 WHERE user_id = ?", [chosen.id]).catch(() => undefined);
  return { ok: true, user: { id: chosen.id, name: `${chosen.firstname} ${chosen.lastname}`.trim(), email: chosen.email }, needsRehash };
}
