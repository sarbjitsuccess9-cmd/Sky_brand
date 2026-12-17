import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword } from "@/lib/password";
import { checkPassword } from "@/lib/passwordPolicy";
import { allowShared } from "@/lib/rateLimit";
import { revokeSessionsFor } from "@/lib/sessionRevoke";
import { sendMail } from "@/features/auth/mail";
import { requestMeta } from "@/features/staffv2/gate";
import { ensureStaffProfile } from "@/features/staffv2/profileSync";
import { auditAs } from "../audit";
import { clearFailures } from "./lockout";
import { staffRowSql } from "./legacy";

/**
 * One-time set-password links for staff (table sky_staff_tokens, migration 120). The page is /admin/setup-password?token=…
 *
 *   createStaffInvite(staffId, "invite")  a new staff member chooses a first password   (valid 7 days, e-mailed)
 *   createStaffInvite(staffId, "reset")   an existing member gets a reset link          (valid 30 minutes, e-mailed)
 *   createStaffInvite(staffId, "setup")   first-run admin password, handed over by hand (valid 30 minutes, not e-mailed unless asked)
 *
 * Only the SHA-256 of the token is stored. A link works once; making a new one cancels every older unused link of that person.
 * Other workstreams (HR, no-code roles) create staff accounts and call this to send them in — they never see or store a password.
 */
export type InviteKind = "setup" | "reset" | "invite";
export const INVITE_TTL_MIN: Record<InviteKind, number> = { setup: 30, reset: 30, invite: 7 * 24 * 60 };

export type StaffInvite = { ok: true; kind: InviteKind; token: string; link: string; expiresAt: Date; emailed: boolean; email: string; name: string } | { ok: false; error: string };

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const staffSetupLink = (token: string) => `${env.appUrl}/admin/setup-password?token=${encodeURIComponent(token)}`;

type Who = { id: number; email: string; name: string };
async function staffWho(staffId: number): Promise<Who | null> {
  return one<Who>(
    `SELECT u.id, u.email, TRIM(CONCAT(u.firstname,' ',COALESCE(u.lastname,''))) AS name FROM users u WHERE u.id = ? AND ${staffRowSql("u")}`,
    [staffId],
  );
}

export async function createStaffInvite(
  staffId: number,
  kind: InviteKind = "invite",
  opts: { by?: number | null; sendEmail?: boolean; ip?: string | null } = {},
): Promise<StaffInvite> {
  const who = await staffWho(Number(staffId));
  if (!who) return { ok: false, error: "Staff member not found." };
  await ensureStaffProfile(who.id).catch(() => null);
  const token = randomBytes(32).toString("base64url");
  const minutes = INVITE_TTL_MIN[kind];
  const ip = opts.ip ?? (await requestMeta()).ip;
  // Older unused links stop working the moment a new one is made.
  await exec("UPDATE sky_staff_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL", [who.id]);
  await exec(
    "INSERT INTO sky_staff_tokens (user_id, kind, token_hash, expires_at, created_by, created_ip) VALUES (?,?,?, NOW() + INTERVAL ? MINUTE, ?, ?)",
    [who.id, kind, sha256(token), minutes, opts.by ?? null, ip],
  );
  const link = staffSetupLink(token);
  const expiresAt = new Date(Date.now() + minutes * 60_000);
  let emailed = false;
  if (opts.sendEmail ?? kind !== "setup") {
    const first = who.name.split(/\s+/)[0] || "there";
    const when = kind === "invite" ? "7 days" : "30 minutes";
    emailed = await sendMail({
      to: who.email,
      subject: kind === "invite" ? "You're invited to the Sky-brand staff console" : "Set your Sky-brand staff password",
      text:
        kind === "invite"
          ? `Hi ${first},\n\nYou've been added to the Sky-brand staff console. Choose your password here — the link works once and expires in ${when}:\n\n${link}\n\nIf you weren't expecting this, ignore this email.`
          : `Hi ${first},\n\nSomeone asked for a link to set the password on your Sky-brand staff account. It works once and expires in ${when}:\n\n${link}\n\nIf this wasn't you, ignore this email — your password stays as it is.`,
    }).catch(() => false);
  }
  await auditAs({ id: opts.by ?? null }, { action: `staff.${kind}_link`, module: "staff", targetType: "staff", targetId: who.id, detail: `${kind} link created for ${who.email}${emailed ? " and e-mailed" : ""}` });
  return { ok: true, kind, token, link, expiresAt, emailed, email: who.email, name: who.name };
}

export type TokenInfo = { userId: number; kind: InviteKind; email: string; name: string; roleName: string | null };

/** Does this token belong to a pending link? (Does not use it up.) */
export async function peekStaffToken(token: string): Promise<TokenInfo | null> {
  if (!token || token.length < 20 || token.length > 120) return null;
  const r = await one<{ user_id: number; kind: InviteKind; email: string; name: string; role_name: string | null }>(
    `SELECT t.user_id, t.kind, u.email, TRIM(CONCAT(u.firstname,' ',COALESCE(u.lastname,''))) AS name, r.name AS role_name
     FROM sky_staff_tokens t JOIN users u ON u.id = t.user_id
     LEFT JOIN sky_staff_profiles p ON p.user_id = u.id LEFT JOIN sky_admin_roles r ON r.id = p.role_id
     WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > NOW() AND ${staffRowSql("u")}`,
    [sha256(token)],
  ).catch(() => null);
  return r ? { userId: r.user_id, kind: r.kind, email: r.email, name: r.name, roleName: r.role_name } : null;
}

export type FinishResult = { ok: true; email: string } | { ok: false; error: string };

/** Public: someone with a link chooses a password. Rate-limited, policy-checked, single use, revokes every older sign-in. */
export async function finishStaffPassword(token: string, password: string, confirm: string): Promise<FinishResult> {
  const { ip } = await requestMeta();
  const th = sha256(token || "").slice(0, 16);
  if (!(await allowShared(`staff-setpw:ip:${ip ?? "?"}`, 12, 10 * 60_000)) || !(await allowShared(`staff-setpw:tok:${th}`, 8, 30 * 60_000))) {
    return { ok: false, error: "Too many tries. Wait a few minutes and try again." };
  }
  const info = await peekStaffToken(token);
  if (!info) return { ok: false, error: "This link has expired or was already used. Ask an Owner for a new one." };
  if (password !== confirm) return { ok: false, error: "The two passwords don't match." };
  const problem = await checkPassword(password, { email: info.email, name: info.name, staff: true });
  if (problem) return { ok: false, error: problem };
  // Use the link up atomically: two people (or two tabs) can never both succeed.
  const used = await exec("UPDATE sky_staff_tokens SET used_at = NOW(), used_ip = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()", [ip, sha256(token)]);
  if (!used.affectedRows) return { ok: false, error: "This link has expired or was already used. Ask an Owner for a new one." };
  await exec("UPDATE users SET password = ? WHERE id = ?", [await hashPassword(password), info.userId]);
  await exec(
    `UPDATE sky_staff_profiles SET status = IF(status = 'invited', 'active', status), invite_hash = NULL, invite_expires_at = NULL, must_reset = 0, password_changed_at = NOW() WHERE user_id = ?`,
    [info.userId],
  );
  await exec("UPDATE sky_staff_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL", [info.userId]);
  await revokeSessionsFor("admin", info.userId, { reason: "Password set from a one-time link" });
  await clearFailures("acct", info.email);
  await exec("INSERT INTO sky_staff_logins (user_id, login, success, reason, ip, user_agent) VALUES (?,?,1,'password_set',?,NULL)", [info.userId, info.email.slice(0, 190), ip]).catch(() => undefined);
  await auditAs({ id: info.userId, name: info.name, email: info.email, role: info.roleName ?? undefined }, { action: "staff.password_set_link", module: "staff", targetType: "staff", targetId: info.userId, detail: `Password chosen from a ${info.kind} link; older sign-ins were signed out` });
  return { ok: true, email: info.email };
}
