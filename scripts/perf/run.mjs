// One-command benchmark against a PRODUCTION build:
//   npm run build                       (in the app folder being measured)
//   node --env-file=.env.local scripts/perf/run.mjs --dir . --port 3100 --label before --conc 50,200 --seconds 20 --out docs/perf/results-before.json
// Starts `next start` itself (NODE_ENV=production), samples the server's RSS (whole process tree) idle and under load, stops it.
import { spawn, execSync } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { runBench } from "./bench.mjs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const dir = path.resolve(arg("dir", "."));
const port = Number(arg("port", 3100));
const label = arg("label", "run");
const concs = String(arg("conc", "50")).split(",").map(Number);
const seconds = Number(arg("seconds", 20));
const out = arg("out", "");
const env = { ...process.env, NODE_ENV: "production", PORT: String(port) };
for (const kv of String(arg("env", "")).split(",").filter(Boolean)) { const [k, v] = kv.split("="); env[k] = v; }

try { await fetch(`http://127.0.0.1:${port}/robots.txt`); console.error(`port ${port} is already in use - stop that server first`); process.exit(1); } catch {}
const server = spawn(process.execPath, [path.join(dir, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
let slog = "";
server.stdout.on("data", (d) => (slog += d)); server.stderr.on("data", (d) => (slog += d));

function treeRssMB() {
  try {
    const pids = execSync(`ps -o pid= --ppid ${server.pid}; echo ${server.pid}`).toString().split(/\s+/).filter(Boolean);
    const all = new Set(pids);
    // include grandchildren
    for (const p of [...all]) { try { for (const c of execSync(`ps -o pid= --ppid ${p}`).toString().split(/\s+/).filter(Boolean)) all.add(c); } catch {} }
    let kb = 0;
    for (const p of all) { try { const m = readFileSync(`/proc/${p}/status`, "utf8").match(/VmRSS:\s+(\d+)/); if (m) kb += Number(m[1]); } catch (e) { void e; } }
    return kb / 1024;
  } catch (e) { console.error("rss sample failed:", e.message); return 0; }
}

// CPU seconds used by a process (utime+stime from /proc). Dividing by the request count gives "CPU ms per request", which stays
// comparable between runs even when other programs share the machine (req/s and latency do not).
function cpuSec(pid) {
  try { const f = readFileSync(`/proc/${pid}/stat`, "utf8").replace(/^.*\) /, "").split(" "); return (Number(f[11]) + Number(f[12])) / 100; } catch { return 0; }
}
function dbPid() { try { return Number(execSync("pgrep -o -x mariadbd || pgrep -o -x mysqld").toString().trim().split("\n")[0]) || 0; } catch { return 0; } }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/api/health`).catch(() => fetch(`http://127.0.0.1:${port}/robots.txt`)); if (r) break; } catch {} await sleep(500); }
await sleep(1500);
const result = { label, dir, node: process.version, cpus: (await import("node:os")).cpus().length, at: new Date().toISOString(), rssIdleMB: +treeRssMB().toFixed(0), runs: [] };
console.log(`[${label}] server up, idle RSS ${result.rssIdleMB} MB`);
for (const conc of concs) {
  const samples = [];
  const appCpu0 = cpuSec(server.pid), dbCpu0 = cpuSec(dbPid());
  const t = setInterval(() => samples.push(treeRssMB()), 500);
  const r = await runBench({ base: `http://127.0.0.1:${port}`, conc, seconds });
  clearInterval(t);
  const appCpu = cpuSec(server.pid) - appCpu0, dbCpu = cpuSec(dbPid()) - dbCpu0;
  // includes the single-user warm-up requests that bench.mjs sends first, so divide by ALL requests it made
  r.appCpuMsPerReq = +((appCpu * 1000) / (r.requests + r.singleRequests)).toFixed(2);
  r.dbCpuMsPerReq = +((dbCpu * 1000) / (r.requests + r.singleRequests)).toFixed(2);
  r.rssPeakMB = +Math.max(...samples).toFixed(0); r.rssAvgMB = +(samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(0);
  result.runs.push(r);
  console.log(`[${label}] conc=${conc}: ${r.rps} req/s p50=${r.p50} p95=${r.p95} p99=${r.p99} errors=${r.errors} redirects=${r.redirects} RSS peak=${r.rssPeakMB}MB app CPU/req=${r.appCpuMsPerReq}ms db CPU/req=${r.dbCpuMsPerReq}ms`);
}
await sleep(3000);
result.rssAfterMB = +treeRssMB().toFixed(0);
await new Promise((r) => { server.once("exit", r); server.kill("SIGKILL"); setTimeout(r, 3000); });
if (out) { mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); writeFileSync(out, JSON.stringify(result, null, 1)); console.log(`wrote ${out}`); }
process.exit(0);
