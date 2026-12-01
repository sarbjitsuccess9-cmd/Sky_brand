// Undo db/seeds/002_demo_entrepreneurs.sql on a live database (run if it was applied by mistake).
//   npm run db:remove-demo
// Deletes the 4 demo entrepreneurs (ids 201–204, matched by id AND demo email) and resets row 200
// (business@test.com) to the values it has in db/original/mvogms_db.sql — only if it still holds the demo values.
import mysql from "mysql2/promise";

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "skybrand",
  charset: "utf8mb4",
});

const DEMO = [
  [201, "meera@halodecor.in"],
  [202, "arjun@voltride.in"],
  [203, "sana@lumenwellness.in"],
  [204, "kabir@kabirexports.com"],
];

let removed = 0;
for (const [id, email] of DEMO) {
  const [r] = await conn.query("DELETE FROM eb_vendor_list WHERE id = ? AND email = ?", [id, email]);
  removed += r.affectedRows;
}
console.log(`Removed ${removed} demo entrepreneur(s).`);

const [reset] = await conn.query(
  `UPDATE eb_vendor_list SET
     profile_image = NULL, business_type = NULL, business_category = NULL, business_subcategory = NULL,
     business_description = NULL, industry_sector = NULL, business_city = NULL, business_state = NULL,
     business_country = 'India', subscription_plan = 'starter', subscription_id = NULL,
     subscription_start_date = NULL, subscription_end_date = NULL, profile_completion_percentage = 0
   WHERE id = 200 AND subscription_id = 'TRIAL-EBUS200' AND profile_image = '/demo/logos/neha-digital.svg'`,
);
console.log(reset.affectedRows ? "Reset row 200 to its original values." : "Row 200 untouched (no demo values found).");

await conn.end();
