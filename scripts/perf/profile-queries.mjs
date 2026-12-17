// Per-page SQL profile: how many statements does ONE request of each page run, and which are slowest?
// Uses MariaDB's slow log written to a table (long_query_time=0), so it works on any build, no code change needed.
// Usage: node --env-file=.env.local scripts/perf/profile-queries.mjs --base http://127.0.0.1:3100 [--n 5] [--top 8]
// Needs a DB user allowed to SET GLOBAL (root over the local socket: set DB_ADMIN_USER / DB_ADMIN_SOCKET) and a running production server.
import mysql from "mysql2/promise";
import { SCENARIOS } from "./scenarios.mjs";
import { mintCookies, makeClient } from "./bench.mjs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("base", "http://127.0.0.1:3100");
const N = Number(arg("n", 5));
const TOP = Number(arg("top", 6));
const admin = await mysql.createConnection({ socketPath: process.env.DB_ADMIN_SOCKET || "/run/mysqld/mysqld.sock", user: process.env.DB_ADMIN_USER || "root", password: process.env.DB_ADMIN_PASSWORD || "", database: "mysql" });
for (const q of ["SET GLOBAL log_output='TABLE'", "SET GLOBAL long_query_time=0", "SET GLOBAL slow_query_log=1"]) await admin.query(q);
const cookies = await mintCookies();
const get = makeClient(base, 4);
const norm = (s) => s.replace(/\s+/g, " ").replace(/'[^']*'/g, "?").replace(/\b\d+\b/g, "?").slice(0, 150);
const out = [];
const html = await new Promise((res) => import("node:http").then((h) => h.get(new URL("/shop", base), (m) => { let b = ""; m.on("data", (c) => (b += c)); m.on("end", () => res(b)); })));
const slugs = { product: (html.match(/href="\/shop\/p\/([^"?#]+)"/) || [])[1], category: (html.match(/href="\/shop\/category\/([^"?#]+)"/) || [])[1] };
for (const s of SCENARIOS) {
  if (s.role && !cookies[s.role]) continue;
  const path = s.path.replace("{product}", slugs.product).replace("{category}", slugs.category);
  await get(path, cookies[s.role]); // warm
  await admin.query("TRUNCATE mysql.slow_log");
  const t0 = Date.now();
  for (let i = 0; i < N; i++) await get(path, cookies[s.role]);
  const [rows] = await admin.query("SELECT sql_text, TIME_TO_SEC(query_time)*1000 AS ms, rows_examined, rows_sent FROM mysql.slow_log WHERE user_host LIKE '%sky%' AND sql_text NOT LIKE '%slow_log%'");
  const exact = new Map();
  for (const r of rows) { const k = String(r.sql_text).replace(/\s+/g, " ").slice(0, 400); exact.set(k, (exact.get(k) || 0) + 1); }
  // identical statement (same text AND parameters) issued more than once inside ONE request = wasted work
  const dupes = [...exact.entries()].filter(([, c]) => c / N > 1.5).map(([sql, c]) => ({ timesPerReq: +(c / N).toFixed(1), sql: sql.slice(0, 160) })).sort((a, b) => b.timesPerReq - a.timesPerReq);
  const by = new Map();
  for (const r of rows) {
    const k = norm(String(r.sql_text));
    const e = by.get(k) || { sql: k, n: 0, ms: 0, ex: 0 };
    e.n++; e.ms += Number(r.ms); e.ex += Number(r.rows_examined); by.set(k, e);
  }
  const list = [...by.values()].filter((e) => e.n >= N).sort((a, b) => b.ms - a.ms); // only statements issued by every request
  const stmts = list.reduce((a, e) => a + e.n, 0) / N;
  const dbms = list.reduce((a, e) => a + e.ms, 0) / N;
  out.push({ page: s.name, path, dupes: dupes.slice(0, 8), statementsPerRequest: +stmts.toFixed(1), dbMsPerRequest: +dbms.toFixed(1), top: list.slice(0, TOP).map((e) => ({ perReq: +(e.n / N).toFixed(1), msPerReq: +(e.ms / N).toFixed(2), rowsExaminedPerReq: Math.round(e.ex / N), sql: e.sql })) });
  console.log(`${s.name.padEnd(20)} ${String(stmts.toFixed(1)).padStart(5)} stmts/req  ${dbms.toFixed(1).padStart(7)} ms DB/req  ${dupes.length} repeated-identical`);
}
for (const q of ["SET GLOBAL slow_query_log=0", "SET GLOBAL long_query_time=10", "TRUNCATE mysql.slow_log"]) await admin.query(q);
await admin.end();
const file = arg("out", "");
if (file) (await import("node:fs")).writeFileSync(file, JSON.stringify(out, null, 1));
process.exit(0);
