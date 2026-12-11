// Deletes visit tracking older than the retention window (settings.track_retention_days, default 180).
//   node --env-file-if-exists=.env.local scripts/cs-retention.mjs [days]
// Run daily from cron / the automation scheduler. (The app also purges opportunistically every ~6 h while it is serving traffic.)
import mysql from "mysql2/promise";

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME ?? "skybrand",
});
let days = Number(process.argv[2]);
if (!Number.isFinite(days) || days < 30) {
  const [rows] = await conn.query("SELECT `value` FROM settings WHERE `key` = 'track_retention_days'");
  days = Number(rows[0]?.value) || 180;
}
days = Math.min(730, Math.max(30, days));
const [v] = await conn.query("DELETE FROM sky_page_views WHERE viewed_at < NOW() - INTERVAL ? DAY", [days]);
const [s] = await conn.query("DELETE FROM sky_sessions WHERE last_seen < NOW() - INTERVAL ? DAY", [days]);
console.log(`Purged ${v.affectedRows} page views and ${s.affectedRows} sessions older than ${days} days.`);
await conn.end();
