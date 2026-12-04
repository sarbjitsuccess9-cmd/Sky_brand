// Closes the open cycle of MLM Business Builder programmes: shares global pools, flushes carried volume as each plan says,
// snapshots ranks and resets personal volume. Safe to run twice for the same cycle (mlmbiz_cycles is UNIQUE per programme + key).
//
//   node --env-file-if-exists=.env.local scripts/mlmbiz-cycle.mjs                 # every live programme, current period key
//   node --env-file-if-exists=.env.local scripts/mlmbiz-cycle.mjs --program=12    # one programme
//   node --env-file-if-exists=.env.local scripts/mlmbiz-cycle.mjs --key=2026-12   # name the period being closed (daily 2026-12-04, weekly 2026-W49, monthly 2026-12)
//
// Run it when a period ENDS (cron / "Sky team runs your cycle close"). It is deliberately not scheduled by the app.
import { register } from "node:module";
import mysql from "mysql2/promise";

register("./mlmbiz-ts-hook.mjs", import.meta.url);
const { closeCycleRun } = await import("../src/features/mlmbiz/engine/persist.ts");

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "skybrand",
  charset: "utf8mb4",
  dateStrings: true,
  decimalNumbers: true,
});
const q = {
  q: async (sql, p = []) => (await conn.query(sql, p))[0],
  x: async (sql, p = []) => {
    const r = (await conn.query(sql, p))[0];
    return { insertId: r.insertId, affectedRows: r.affectedRows };
  },
};
const only = arg("program");
const [programs] = await conn.query("SELECT id, name FROM mlmbiz_programs WHERE status = 'live'" + (only ? " AND id = ?" : ""), only ? [Number(only)] : []);
for (const p of programs) {
  try {
    await conn.beginTransaction();
    const r = await closeCycleRun(q, p.id, arg("key"));
    await conn.commit();
    console.log(`#${p.id} ${p.name}: ${r.message}`);
  } catch (e) {
    await conn.rollback();
    console.error(`#${p.id} ${p.name}: FAILED — ${e.message}`);
    process.exitCode = 1;
  }
}
await conn.end();
