// Clears the app-owned data of programs that were left more than 15 days ago (sky_program_memberships.purge_after).
//   node --env-file-if-exists=.env.local scripts/purge-left-programs.mjs          # do it
//   node --env-file-if-exists=.env.local scripts/purge-left-programs.mjs --dry    # only list what would be cleared
// Not scheduled automatically — run it from cron / Task Scheduler (e.g. daily) when you want the 15-day rule enforced.
// Legacy PHP rows (client_list, vendor_list, …) are never deleted: the account stays switched off, and shoppers' order
// history is kept. Only an agent can bring purged data back (set recovered_by / note on the membership row).
import mysql from "mysql2/promise";

const dry = process.argv.includes("--dry");
const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "skybrand",
  charset: "utf8mb4",
});

// App-owned tables per role: [table, column holding the account id, optional column holding the role + its value].
// Constants only (never user input). Tables that don't exist yet are skipped.
const T = (table, idCol, roleCol, roleVal) => ({ table, idCol, roleCol, roleVal });
const SELLER = ["seller_notifications", "seller_profiles", "seller_shipping_rates", "seller_product_regions", "seller_returns", "seller_review_replies", "seller_leads", "seller_documents", "ca_requests", "seller_designs", "seller_turnover_entries", "seller_ad_campaigns", "seller_posts", "seller_pulse_answers"];
const TARGETS = {
  customer: [T("consultant_bookings", "user_id", "user_role", "customer"), T("course_enrollments", "user_id", "user_role", "customer")],
  entrepreneur: [
    ...["eb_ideas", "eb_suppliers", "eb_purchase_orders", "eb_meetings", "eb_messages"].map((t) => T(t, "user_id")),
    T("consultant_bookings", "user_id", "user_role", "entrepreneur"),
    T("course_enrollments", "user_id", "user_role", "entrepreneur"),
  ],
  vendor: SELLER.map((t) => T(t, "seller_id", "seller_role", "vendor")),
  retailer: SELLER.map((t) => T(t, "seller_id", "seller_role", "retailer")),
  network: [T("consultant_bookings", "user_id", "user_role", "network"), T("course_enrollments", "user_id", "user_role", "network")],
  franchise: [T("consultant_bookings", "user_id", "user_role", "franchise"), T("course_enrollments", "user_id", "user_role", "franchise")],
};

const [due] = await conn.query("SELECT id, role, account_id, email FROM sky_program_memberships WHERE status = 'left' AND purge_after IS NOT NULL AND purge_after < NOW()");
const [existing] = await conn.query("SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()");
const has = new Set(existing.map((r) => `${r.t}.${r.c}`));

for (const m of due) {
  let cleared = 0;
  for (const t of TARGETS[m.role] ?? []) {
    if (!has.has(`${t.table}.${t.idCol}`) || (t.roleCol && !has.has(`${t.table}.${t.roleCol}`))) continue;
    const where = t.roleCol ? `${t.idCol} = ? AND ${t.roleCol} = ?` : `${t.idCol} = ?`;
    const params = t.roleCol ? [m.account_id, t.roleVal] : [m.account_id];
    if (dry) {
      const [[r]] = await conn.query(`SELECT COUNT(*) AS n FROM ${t.table} WHERE ${where}`, params);
      if (r.n) console.log(`  ${t.table}: ${r.n} row(s)`);
      continue;
    }
    const [res] = await conn.query(`DELETE FROM ${t.table} WHERE ${where}`, params);
    cleared += res.affectedRows;
  }
  console.log(`${dry ? "would clear" : "cleared"} ${m.role} #${m.account_id} (${m.email ?? "no email"})${dry ? "" : ` — ${cleared} rows`}`);
  if (!dry) await conn.query("UPDATE sky_program_memberships SET status = 'purged', note = CONCAT_WS(' · ', note, CONCAT('purged ', CURDATE())) WHERE id = ?", [m.id]);
}
if (!due.length) console.log("Nothing to purge.");
await conn.end();
