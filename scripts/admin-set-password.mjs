// First-run / recovery tool for the staff console. Run it on the server (or anywhere that can reach the database).
//
//   node --env-file-if-exists=.env.local scripts/admin-set-password.mjs --link admin@skybrand.in
//        → prints  APP_URL/admin/setup-password?token=…   (one-time, 30 minutes). Open it in a browser and choose the password there.
//
//   node --env-file-if-exists=.env.local scripts/admin-set-password.mjs admin@skybrand.in
//        → asks for the new password twice (typing is hidden) and sets it.
//   ADMIN_NEW_PASSWORD='…' node --env-file-if-exists=.env.local scripts/admin-set-password.mjs admin@skybrand.in
//        → non-interactive (CI / hosting shell). The value is read from the environment and never printed.
//
// Options:  --final        do not ask them to change it again at next sign-in (default: the person must choose their own password after signing in)
//           --list         show who holds full access (no passwords or hashes are ever shown)
//
// What it does to the account: replaces the password hash (bcrypt, same as the app), clears the published starter password, makes the
// person choose again at next sign-in (unless --final), cancels every unused set-password link, signs out every existing session,
// clears the sign-in lock, and writes an audit-log row. It never prints a password, a hash or a token other than the link you asked for.
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import readline from "node:readline";
import { passwordProblem, breachedPassword } from "../src/lib/passwordPolicy.ts";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const email = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();
const wantLink = flag("--link");
const final = flag("--final");

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1", port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "", database: process.env.DB_NAME ?? "skybrand", charset: "utf8mb4",
});
const done = async (code, msg) => { if (msg) console[code ? "error" : "log"](msg); await conn.end(); process.exit(code); };
const q = async (sql, p = []) => (await conn.query(sql, p))[0];

if (flag("--list")) {
  const rows = await q(
    `SELECT u.id, u.email, COALESCE(r.name, 'Owner') AS role, p.status, (p.must_reset = 1) AS must_change, (t.enabled = 1) AS two_step
     FROM users u JOIN sky_staff_profiles p ON p.user_id = u.id LEFT JOIN sky_admin_roles r ON r.id = p.role_id LEFT JOIN sky_staff_totp t ON t.user_id = u.id
     WHERE p.is_owner = 1 OR r.is_all = 1 ORDER BY u.id`,
  );
  console.log("\nStaff with full access:\n");
  for (const r of rows) console.log(`  #${r.id}  ${r.email}  ·  ${r.role}  ·  ${r.status}  ·  2-step ${r.two_step ? "on" : "OFF"}${r.must_change ? "  ·  must change password" : ""}`);
  await done(0, "");
}

if (!email) await done(2, "Usage: node --env-file-if-exists=.env.local scripts/admin-set-password.mjs [--link] [--final] <staff e-mail>\n       node ... scripts/admin-set-password.mjs --list");

const [u] = await q(
  "SELECT id, email, CONCAT(firstname,' ',COALESCE(lastname,'')) AS name FROM users WHERE LOWER(TRIM(email)) = ? OR LOWER(TRIM(username)) = ? ORDER BY id LIMIT 1",
  [email, email],
);
if (!u) await done(1, `No staff account with the e-mail or username "${email}". Check the spelling (node scripts/admin-set-password.mjs --list shows the full-access accounts).`);

const audit = (action, detail) =>
  q("INSERT INTO sky_audit_log (staff_id, staff_name, staff_email, action, module, target_type, target_id, detail) VALUES (NULL, 'Server script', 'cli', ?, 'staff', 'staff', ?, ?)", [action, String(u.id), detail])
    .catch(() => undefined);

if (wantLink) {
  const token = randomBytes(32).toString("base64url");
  await q("UPDATE sky_staff_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL", [u.id]);
  await q("INSERT INTO sky_staff_tokens (user_id, kind, token_hash, expires_at, created_ip) VALUES (?, 'setup', ?, NOW() + INTERVAL 30 MINUTE, 'cli')", [u.id, createHash("sha256").update(token).digest("hex")]);
  await audit("staff.setup_link", `Set-password link created from the server script for ${u.email}`);
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  console.log(`\nOne-time set-password link for ${u.email} (works once, expires in 30 minutes):\n\n  ${base}/admin/setup-password?token=${token}\n`);
  if (!process.env.APP_URL) console.log("  (APP_URL is not set, so the address above uses http://localhost:3000 — replace it with your real site address.)\n");
  await done(0, "");
}

function ask(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl.output;
    let muted = false;
    const write = out.write.bind(out);
    out.write = (s, ...r) => (muted ? true : write(s, ...r));
    rl.question(prompt, (a) => { muted = false; out.write = write; write("\n"); rl.close(); resolve(a); });
    muted = true;
  });
}

let pw = process.env.ADMIN_NEW_PASSWORD ?? "";
if (!pw) {
  if (!process.stdin.isTTY) await done(2, "No terminal to type in. Set ADMIN_NEW_PASSWORD in the environment, or use --link to get a set-password link instead.");
  pw = await ask(`New password for ${u.email} (hidden): `);
  if (pw !== (await ask("Type it again: "))) await done(1, "The two passwords did not match. Nothing was changed.");
}
const problem = passwordProblem(pw, { email: u.email, name: u.name, staff: true });
if (problem) await done(1, `${problem} Nothing was changed.`);
if (await breachedPassword(pw)) await done(1, "That password appears in a public data breach. Choose another. Nothing was changed.");

const hash = (await bcrypt.hash(pw, 12)).replace(/^\$2[ab]\$/, "$2y$");
await q("UPDATE users SET password = ?, last_login = last_login WHERE id = ?", [hash, u.id]);
await q("UPDATE sky_staff_profiles SET must_reset = ?, status = IF(status = 'invited', 'active', status), invite_hash = NULL, invite_expires_at = NULL, password_changed_at = NOW() WHERE user_id = ?", [final ? 0 : 1, u.id]);
await q("UPDATE sky_staff_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL", [u.id]);
await q(
  `INSERT INTO sky_session_revocations (user_role, user_id, revoked_before, reason, staff_id) VALUES ('admin', ?, NOW(), 'Password set from the server script', NULL)
   ON DUPLICATE KEY UPDATE revoked_before = NOW(), reason = VALUES(reason), created_at = NOW()`,
  [u.id],
).catch(() => undefined);
await q("DELETE FROM sky_auth_lock WHERE k = ?", [`acct:${u.email.toLowerCase()}`]).catch(() => undefined);
await audit("staff.password_set_cli", `Password replaced from the server script${final ? "" : " (must be changed at next sign-in)"}; older sign-ins signed out`);
console.log(`\nPassword set for ${u.email}. Every earlier sign-in was ended${final ? "." : " and they will be asked to choose their own password after signing in."}`);
console.log("Full-access accounts must also set up their 2-step code on first sign-in (production).\n");
await done(0, "");
