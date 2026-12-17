// Turns run.mjs result files into Markdown tables (median over repeated runs).
//   node scripts/perf/report.mjs --conc 50 before1.json before2.json -- after1.json after2.json
const argv = process.argv.slice(2);
const conc = Number(argv[argv.indexOf("--conc") + 1] || 50);
const rest = argv.filter((_, i) => i !== argv.indexOf("--conc") && i !== argv.indexOf("--conc") + 1);
const split = rest.indexOf("--");
const A = split < 0 ? rest : rest.slice(0, split);
const B = split < 0 ? [] : rest.slice(split + 1);
import { readFileSync } from "node:fs";
const load = (f) => JSON.parse(readFileSync(f, "utf8"));
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
function agg(files) {
  const runs = files.map(load).map((r) => ({ ...r, run: r.runs.find((x) => x.conc === conc) })).filter((r) => r.run);
  const pick = (f) => med(runs.map((r) => f(r.run)));
  const urls = Object.keys(runs[0]?.run.single ?? {});
  return {
    n: runs.length,
    idle: med(runs.map((r) => r.rssIdleMB)),
    rps: pick((x) => x.rps), p50: pick((x) => x.p50), p95: pick((x) => x.p95), p99: pick((x) => x.p99), errors: runs.reduce((a, r) => a + r.run.errors, 0),
    peak: pick((x) => x.rssPeakMB), cpu: pick((x) => x.appCpuMsPerReq ?? 0), dbcpu: pick((x) => x.dbCpuMsPerReq ?? 0),
    single: Object.fromEntries(urls.map((u) => [u, med(runs.map((r) => r.run.single[u]?.p50 ?? 0))])),
    per: Object.fromEntries(urls.map((u) => [u, { p50: med(runs.map((r) => r.run.perUrl[u]?.p50 ?? 0)), p95: med(runs.map((r) => r.run.perUrl[u]?.p95 ?? 0)) }])),
    bytes: Object.fromEntries(urls.map((u) => [u, runs[0].run.single[u]?.bytes ?? 0])),
  };
}
const a = agg(A), b = B.length ? agg(B) : null;
const row = (label, x, y) => `| ${label} | ${x}${y !== undefined ? ` | ${y}` : ""} |`;
const pc = (x, y) => (x ? `${(((y - x) / x) * 100).toFixed(0)}%` : "-");
console.log(`Concurrency ${conc} — median of ${a.n}${b ? ` / ${b.n}` : ""} run(s)\n`);
if (b) {
  console.log("| metric | before | after | change |\n|---|---|---|---|");
  const m = (name, k, unit = "") => console.log(`| ${name} | ${a[k]}${unit} | ${b[k]}${unit} | ${pc(a[k], b[k])} |`);
  m("requests / second", "rps"); m("latency p50 (ms)", "p50"); m("latency p95 (ms)", "p95"); m("latency p99 (ms)", "p99");
  m("server CPU per request (ms)", "cpu"); m("MariaDB CPU per request (ms)", "dbcpu"); m("server RSS idle (MB)", "idle"); m("server RSS peak under load (MB)", "peak");
  console.log(`| errors (5xx / connection) | ${a.errors} | ${b.errors} | |`);
  console.log("\n| page (single user, median ms) | before | after | change |\n|---|---|---|---|");
  for (const u of Object.keys(a.single)) console.log(`| ${u} | ${a.single[u]} | ${b.single[u]} | ${pc(a.single[u], b.single[u])} |`);
} else {
  console.log("| metric | value |\n|---|---|");
  console.log(row("requests / second", a.rps)); console.log(row("latency p50 (ms)", a.p50)); console.log(row("latency p95 (ms)", a.p95)); console.log(row("latency p99 (ms)", a.p99));
  console.log(row("errors (5xx / connection)", a.errors)); console.log(row("server CPU per request (ms)", a.cpu)); console.log(row("MariaDB CPU per request (ms)", a.dbcpu));
  console.log(row("server RSS idle (MB)", a.idle)); console.log(row("server RSS peak under load (MB)", a.peak));
  console.log("\n| page | HTML bytes | single-user p50 (ms) | p50 under load (ms) | p95 under load (ms) |\n|---|---|---|---|---|");
  for (const u of Object.keys(a.single)) console.log(`| ${u} | ${a.bytes[u]} | ${a.single[u]} | ${a.per[u].p50} | ${a.per[u].p95} |`);
}
