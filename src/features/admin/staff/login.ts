import "server-only";
import { exec, one, query } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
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

export async function authenticateStaff(loginIn: string, password: string, code: string, ip: string | null): Promise<StaffAuth> {
  const login = loginIn.trim().toLowerCase();
  const cands = await query<Cand>(
    `SELECT u.id, u.firstname, u.lastname, u.email, u.username, u.password, u.user_type, u.status, u.is_active FROM users u
     WHERE ${staffRowSql("u")} AND (LOWER(TRIM(u.email)) = ? OR LOWER(TRIM(u.username)) = ?) ORDER BY u.id LIMIT 5`,
    [login, login],
  );
  if (!cands.length) return refuse("unknown_user", null);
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
    const k = normaliseStaff(first).hash;
    return refuse(k === "empty" ? "empty_password" : k === "unknown" ? "unsupported_hash" : "bad_password", first.id);
  }
  if (!normaliseStaff(chosen).active) return refuse("inactive", chosen.id);
  await ensureStaffProfile(chosen.id);
  const gate = await staffLoginGate(chosen.id);
  if (!gate.ok) return refuse(gate.reason, chosen.id);
  const g = await evaluateGate(chosen.id, ip).catch(() => null);
  if (g && !g.ok) return refuse(g.reason, chosen.id);
  if (await totpEnabled(chosen.id).catch(() => false)) {
    if (!code.trim()) return refuse("code_required", chosen.id, true);
    if (!(await verifyTotp(chosen.id, code))) return refuse("bad_code", chosen.id, true);
  }
  return { ok: true, user: { id: chosen.id, name: `${chosen.firstname} ${chosen.lastname}`.trim(), email: chosen.email }, needsRehash };
}
