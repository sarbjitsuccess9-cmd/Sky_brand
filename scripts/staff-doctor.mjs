// Diagnose why a staff member cannot sign in to /admin/login. Prints what is in the DB (never a password or a hash), what the sign-in code
// would decide for each row, and what to do about it.
//
//   node --env-file-if-exists=.env.local scripts/staff-doctor.mjs <email | username | user id>
//   DOCTOR_PASSWORD='the password they type' node --env-file-if-exists=.env.local scripts/staff-doctor.mjs someone@example.in
//
// The rules live in src/features/admin/staff/legacy.ts (shared with the app), so this cannot disagree with the login page.
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { normaliseStaff, LOGIN_REASONS } from "../src/features/admin/staff/legacy.ts";

const arg = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!arg) {
  console.error("Usage: node --env-file-if-exists=.env.local scripts/staff-doctor.mjs <email | username | user id>");
  process.exit(2);
}
const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1", port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "", database: process.env.DB_NAME ?? "skybrand", charset: "utf8mb4",
});
const q = async (sql, p = []) => { try { return (await conn.query(sql, p))[0]; } catch (e) { return { error: e.sqlMessage ?? e.message }; } };
const ok = (m) => console.log(`  [ok]    ${m}`);
const bad = (m) => console.log(`  [FIX]   ${m}`);
const info = (m) => console.log(`  [info]  ${m}`);

const login = arg.trim().toLowerCase();
const rows = await q(
  "SELECT id, firstname, lastname, email, username, user_type, status, is_active, password, last_login FROM users WHERE LOWER(TRIM(email)) = ? OR LOWER(TRIM(username)) = ? OR id = ? ORDER BY id LIMIT 10",
  [login, login, /^\d+$/.test(login) ? Number(login) : -1],
);
console.log(`\nStaff doctor — looking for "${arg}"\n`);
if (rows.error) { console.log(`Could not read the users table: ${rows.error}`); process.exit(1); }
if (!rows.length) {
  bad(`No row in users has that e-mail, username or id. Check the spelling, or create the person in Admin → Staff.`);
  const like = await q("SELECT id, email, username FROM users WHERE LOWER(email) LIKE ? OR LOWER(username) LIKE ? LIMIT 5", [`%${login.split("@")[0]}%`, `%${login.split("@")[0]}%`]);
  if (Array.isArray(like) && like.length) info(`Similar rows: ${like.map((r) => `#${r.id} ${r.email}`).join(", ")}`);
  await conn.end();
  process.exit(1);
}
if (rows.length > 1) info(`${rows.length} rows match; the sign-in page tries them in id order and takes the first whose password fits.`);

const typed = process.env.DOCTOR_PASSWORD;
let blockers = 0;
for (const r of rows) {
  const n = normaliseStaff(r);
  console.log(`\n#${r.id}  ${`${r.firstname} ${r.lastname}`.trim()}  <${r.email}>  username "${r.username}"`);
  console.log(`  user_type: "${r.user_type}" → ${n.staffType ? "treated as staff" : "NOT treated as staff"}${n.adminType ? " (administrator type)" : ""}`);
  console.log(`  status=${r.status}  is_active="${r.is_active}" → ${n.active ? "active" : "inactive"}`);
  console.log(`  password stored as: ${n.hash}${n.hash === "empty" ? " (nothing stored)" : ""}  last sign-in: ${r.last_login ? new Date(r.last_login).toISOString().slice(0, 16).replace("T", " ") : "never"}`);
  if (!n.staffType) { bad(`user_type "${r.user_type}" names another audience, so the staff login ignores this row. Change users.user_type or use the right login page.`); blockers++; }
  if (!n.active) { bad(`Account inactive: set users.status = 1 (or is_active to "1") — or reactivate in Admin → Staff.`); blockers++; }
  if (n.hash === "empty") { bad(`No password stored. Owner: Admin → Staff → this person → send a new invite link.`); blockers++; }
  else if (!n.canVerify) { bad(`Password is in a format the app cannot check. Owner: set a new password or send an invite link.`); blockers++; }
  else if (typed !== undefined) {
    const stored = String(r.password).trim();
    const match = n.hash === "bcrypt" ? await bcrypt.compare(typed, stored)
      : createHash(n.hash).update(typed).digest("hex") === stored.toLowerCase();
    if (match) ok("The password you supplied matches."); else { bad("The password you supplied does NOT match."); blockers++; }
    if (match && n.hash !== "bcrypt") info(`Legacy ${n.hash} hash: it works for sign-in. (It is left as is unless LEGACY_PASSWORD_UPGRADE=1.)`);
  } else info("Set DOCTOR_PASSWORD=… to also check the password they type (it is never printed).");

  const p = await q("SELECT p.status, p.is_owner, p.must_reset, p.last_login_at, r.name AS role FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id WHERE p.user_id = ?", [r.id]);
  if (p.error) info(`Staff profile tables not found (${p.error}) — run npm run db:migrate. Until then the old rules apply.`);
  else if (!p.length) {
    info(n.adminType ? "No staff profile yet: one is created automatically (Owner) at the first sign-in." : `No staff profile yet: one is created automatically at the first sign-in with the least-privilege "Read-only analyst" role.`);
  } else {
    const x = p[0];
    console.log(`  profile: ${x.status}${x.is_owner ? ", Owner" : ""}, role "${x.role ?? "none"}"${x.must_reset ? ", must reset password" : ""}`);
    if (x.status === "suspended") { bad(LOGIN_REASONS.suspended.message + " Reactivate in Admin → Staff."); blockers++; }
    if (x.status === "invited") { bad(LOGIN_REASONS.invite_pending.message + " Re-send the invite link from Admin → Staff."); blockers++; }
  }

  const org = await q("SELECT o.position_id, o.type_id, o.office_id, ps.name AS position, ps.requires_2fa FROM sky_staff_org o LEFT JOIN sky_positions ps ON ps.id = o.position_id WHERE o.user_id = ?", [r.id]);
  if (!org.error && org.length) console.log(`  position: ${org[0].position ?? "none"}${org[0].requires_2fa ? " (2-step required)" : ""}`);
  const hrs = await q("SELECT scope, COUNT(*) AS n FROM sky_staff_hours WHERE (scope = 'staff' AND scope_id = ?) OR (scope = 'default') OR (scope = 'position' AND scope_id = ?) GROUP BY scope", [r.id, org[0]?.position_id ?? -1]);
  if (!hrs.error && hrs.length) info(`Login hours defined at: ${hrs.map((h) => `${h.scope} (${h.n} windows)`).join(", ")} — outside them sign-in is refused with "outside login hours" (Owners are exempt).`);
  const tot = await q("SELECT enabled FROM sky_staff_totp WHERE user_id = ?", [r.id]);
  if (!tot.error && tot.length && tot[0].enabled) info("2-step sign-in is on: the form will ask for the 6-digit code.");

  const lg = await q("SELECT success, reason, created_at FROM sky_staff_logins WHERE user_id = ? ORDER BY id DESC LIMIT 5", [r.id]);
  if (!lg.error && lg.length) {
    console.log("  recent sign-ins:");
    for (const l of lg) console.log(`    ${new Date(l.created_at).toISOString().slice(0, 16).replace("T", " ")}  ${l.success ? "ok" : "refused"}  ${LOGIN_REASONS[l.reason]?.label ?? l.reason}`);
  }
}
console.log(blockers ? `\n${blockers} thing(s) to fix above.\n` : "\nNothing in the data stops this person from signing in.\n");
await conn.end();
process.exit(blockers ? 1 : 0);
