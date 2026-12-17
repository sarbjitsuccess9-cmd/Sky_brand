// Applies db/migrations/*.sql then db/seeds/*.sql, in filename order, once each.
// Applied files are recorded in the `sky_migrations` table, so re-running is safe.
//   npm run db:migrate          apply anything new
//   npm run db:status           list applied / pending files
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";

const root = path.resolve(import.meta.dirname, "..");
const dirs = ["db/migrations", "db/seeds"];
const statusOnly = process.argv.includes("--status");
// Demo accounts/products/orders use fixed ids, so they only load when SEED_DEMO=1 (fresh dev database).
// Leave it unset or 0 on a live database such as the PHP mvogms_db.
const skipDemo = process.env.SEED_DEMO !== "1";
const DEMO_SEEDS = new Set([
  "002_demo_entrepreneurs.sql",
  "003_catalog.sql",
  "004_demo_activity.sql",
  "005_halo_hero_image.sql",
  "020_storefront_demo_polish.sql",
  "065_demo_seller.sql",
  "078_demo_mlm.sql",
  "085_demo_supply.sql",
  "079_demo_enquiries.sql",
  "093_demo_staff_roles.sql",
  "084_demo_leadgen.sql",
  "094_demo_influencers.sql",
]);

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "skybrand",
  multipleStatements: true,
  charset: "utf8mb4",
});

// Only one process migrates at a time (two app copies starting together with AUTO_MIGRATE=1).
if (!statusOnly) {
  const [[lock]] = await conn.query("SELECT GET_LOCK('sky_db_migrate', 120) AS got");
  if (!lock.got) {
    console.log("Another process is applying migrations — skipping here.");
    await conn.end();
    process.exit(0);
  }
}

await conn.query(`CREATE TABLE IF NOT EXISTS sky_migrations (
  name VARCHAR(190) NOT NULL PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

const [appliedRows] = await conn.query("SELECT name FROM sky_migrations");
const applied = new Set(appliedRows.map((r) => r.name));

let ran = 0;
for (const dir of dirs) {
  const files = (await readdir(path.join(root, dir)).catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const key = `${dir}/${file}`;
    if (statusOnly) {
      console.log(`${applied.has(key) ? "applied" : "PENDING"}  ${key}`);
      continue;
    }
    if (applied.has(key)) continue;
    if (skipDemo && dir === "db/seeds" && DEMO_SEEDS.has(file)) {
      console.log(`skip ${key} (demo data: set SEED_DEMO=1 to load)`);
      continue;
    }
    const sql = await readFile(path.join(root, dir, file), "utf8");
    process.stdout.write(`→ ${key} ... `);
    try {
      await conn.query(sql);
      await conn.query("INSERT INTO sky_migrations (name) VALUES (?)", [key]);
      console.log("ok");
      ran++;
    } catch (err) {
      console.log("FAILED");
      console.error(err.sqlMessage ?? err.message);
      await conn.end();
      process.exit(1);
    }
  }
}
if (!statusOnly) console.log(ran ? `Applied ${ran} file(s).` : "Database is up to date.");
await conn.end();
