// Daily SEO job: rebuilds URL snapshot, refreshes llms files, recomputes the refresh queue + "questions to answer today",
// writes the SEO health report and pings IndexNow (only when SEO_INDEXNOW_KEY is set and SITE_URL is a public https site).
// Idempotent — safe to run any number of times a day. Needs the app running (it calls POST {SITE_URL}/api/seo/run).
//
//   node --env-file-if-exists=.env.local scripts/seo-daily.mjs
//   Linux cron (06:15 daily):   15 6 * * *  cd /srv/sky && node --env-file=.env.local scripts/seo-daily.mjs >> seo-daily.log 2>&1
//   Windows Task Scheduler:     program "node"  args "--env-file=.env.local scripts/seo-daily.mjs"  start in the project folder
//
// Env: SITE_URL (or APP_URL) base URL of the running app · SEO_CRON_SECRET shared secret (required in production)
//      SEO_INDEXNOW_KEY (optional) · SEO_DAILY_SKIP_FETCH=1 to skip HTTP page checks.
const base = (process.env.SITE_URL || process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const headers = { "content-type": "application/json" };
if (process.env.SEO_CRON_SECRET) headers.authorization = `Bearer ${process.env.SEO_CRON_SECRET}`;
try {
  const res = await fetch(`${base}/api/seo/run`, { method: "POST", headers, body: "{}", signal: AbortSignal.timeout(280_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { console.error(`SEO daily failed: HTTP ${res.status}`, body); process.exit(1); }
  console.log(`[${new Date().toISOString()}] SEO daily ok`, JSON.stringify(body.summary));
} catch (e) {
  console.error("SEO daily could not reach the app at", base, "-", e?.message ?? e);
  process.exit(1);
}
