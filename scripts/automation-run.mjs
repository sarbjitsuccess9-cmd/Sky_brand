// Cron helper for the automation scheduler. Calls POST /api/automation/run on your running site.
//   * * * * *  cd /path/to/Sky_brand && node --env-file-if-exists=.env.local scripts/automation-run.mjs
//   node scripts/automation-run.mjs --job=digest.daily --force      (run one job now)
// Env: APP_URL (default http://localhost:3000), AUTOMATION_SECRET (required in production).
const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? "1"]));
const qs = new URLSearchParams();
if (args.job) qs.set("job", args.job);
if (args.force) qs.set("force", "1");
const url = `${base}/api/automation/run${qs.size ? `?${qs}` : ""}`;
try {
  const res = await fetch(url, { method: "POST", headers: { "x-automation-secret": process.env.AUTOMATION_SECRET || "" } });
  const text = await res.text();
  console.log(`[automation-run] ${res.status} ${text.slice(0, 2000)}`);
  process.exit(res.ok ? 0 : 1);
} catch (e) {
  console.error("[automation-run] could not reach", url, e?.message ?? e);
  process.exit(1);
}
