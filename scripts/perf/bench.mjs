// Load generator (no dependencies beyond what the app already ships). Closed loop: N workers, each sends the next
// request as soon as the last one finished. Usage (normally via run.mjs):  node --env-file=.env.local scripts/perf/bench.mjs --base http://127.0.0.1:3100
import http from "node:http";
import mysql from "mysql2/promise";
import { SignJWT } from "jose";
import { SCENARIOS, ROLES } from "./scenarios.mjs";

export function pct(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

export async function mintCookies() {
  const secret = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me");
  const db = await mysql.createConnection({ host: process.env.DB_HOST ?? "127.0.0.1", port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER ?? "root", password: process.env.DB_PASSWORD ?? "", database: process.env.DB_NAME ?? "skybrand" });
  const jar = {};
  const roleName = { customer: "customer", entrepreneur: "entrepreneur", vendor: "vendor", network: "network", admin: "admin" };
  for (const [role, def] of Object.entries(ROLES)) {
    const [rows] = await db.query(def.query, [def.email]);
    if (!rows[0]) { console.warn(`  ! no demo row for ${role}`); continue; }
    const tok = await new SignJWT({ uid: Number(rows[0].id), role: roleName[role], name: String(rows[0].name || ""), email: def.email })
      .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1d").sign(secret);
    jar[role] = `sky_session=${tok}`;
  }
  await db.end();
  return jar;
}

export function makeClient(base, maxSockets) {
  const u = new URL(base);
  const agent = new http.Agent({ keepAlive: true, maxSockets, maxFreeSockets: maxSockets });
  return function get(path, cookie) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const req = http.request({ host: u.hostname, port: u.port, path, method: "GET", agent, headers: { cookie: cookie || "", "accept-encoding": "identity", "user-agent": "sky-bench" }, timeout: 60000 }, (res) => {
        let bytes = 0;
        res.on("data", (c) => (bytes += c.length));
        res.on("end", () => resolve({ status: res.statusCode, ms: performance.now() - t0, bytes, location: res.headers.location }));
        res.on("error", () => resolve({ status: 0, ms: performance.now() - t0, bytes }));
      });
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.on("error", () => resolve({ status: 0, ms: performance.now() - t0, bytes: 0 }));
      req.end();
    });
  };
}

async function discover(get) {
  const grab = async (path, re) => { const r = await new Promise((res) => { http.get(new URL(path, BASE), (m) => { let b = ""; m.on("data", (c) => (b += c)); m.on("end", () => res(b)); }).on("error", () => res("")); }); return (r.match(re) || [])[1]; };
  return {
    product: (await grab("/shop", /href="\/shop\/p\/([^"?#]+)"/)) || "x",
    category: (await grab("/shop", /href="\/shop\/category\/([^"?#]+)"/)) || "x",
  };
}
let BASE = "http://127.0.0.1:3100";

/** Runs the whole benchmark and returns a result object. */
export async function runBench({ base, conc = 50, seconds = 20, warm = 3, log = console.log }) {
  BASE = base;
  const cookies = await mintCookies();
  const get = makeClient(base, conc + 5);
  const slugs = await discover(get);
  log(`  slugs: product=${slugs.product} category=${slugs.category}`);
  const scenarios = SCENARIOS.filter((s) => !s.role || cookies[s.role]).map((s) => ({ ...s, path: s.path.replace("{product}", slugs.product).replace("{category}", slugs.category) }));

  // 1) cold-ish first hit + 10 sequential hits per URL (no concurrency) = "single user" latency
  const single = {};
  for (const s of scenarios) {
    const first = await get(s.path, cookies[s.role]);
    const times = [];
    let status = first.status, bytes = first.bytes;
    for (let i = 0; i < 10; i++) { const r = await get(s.path, cookies[s.role]); times.push(r.ms); status = r.status; bytes = r.bytes; }
    times.sort((a, b) => a - b);
    single[s.name] = { path: s.path, status, bytes, first: +first.ms.toFixed(1), p50: +pct(times, 50).toFixed(1), max: +times[times.length - 1].toFixed(1) };
    log(`  single ${s.name.padEnd(20)} ${status} first=${first.ms.toFixed(0)}ms p50=${pct(times, 50).toFixed(0)}ms ${bytes}B`);
  }

  // 2) load
  const pool = scenarios.flatMap((s) => Array(s.weight).fill(s));
  const per = Object.fromEntries(scenarios.map((s) => [s.name, { lat: [], codes: {}, errors: 0 }]));
  const all = [];
  let stop = false, done = 0, errors = 0, non2xx = 0;
  const warmUntil = performance.now() + warm * 1000;
  let measuring = false;
  const worker = async () => {
    while (!stop) {
      const s = pool[Math.floor(Math.random() * pool.length)];
      const r = await get(s.path, cookies[s.role]);
      if (performance.now() < warmUntil) { warmRequests++; continue; }
      measuring = true;
      const p = per[s.name];
      p.codes[r.status] = (p.codes[r.status] || 0) + 1;
      if (r.status === 0 || r.status >= 500) { errors++; p.errors++; }
      else if (r.status >= 300) non2xx++;
      p.lat.push(r.ms); all.push(r.ms); done++;
    }
  };
  let warmRequests = 0;
  const workers = Array.from({ length: conc }, worker);
  await new Promise((r) => setTimeout(r, warm * 1000));
  const t0 = performance.now();
  await new Promise((r) => setTimeout(r, seconds * 1000));
  stop = true;
  const elapsed = (performance.now() - t0) / 1000;
  await Promise.all(workers);
  all.sort((a, b) => a - b);
  const perOut = {};
  for (const [name, p] of Object.entries(per)) {
    p.lat.sort((a, b) => a - b);
    perOut[name] = { n: p.lat.length, p50: +pct(p.lat, 50).toFixed(1), p95: +pct(p.lat, 95).toFixed(1), p99: +pct(p.lat, 99).toFixed(1), errors: p.errors, codes: p.codes };
  }
  return {
    conc, seconds, requests: done, singleRequests: scenarios.length * 11 + (warmRequests), rps: +(done / elapsed).toFixed(1), errors, redirects: non2xx,
    p50: +pct(all, 50).toFixed(1), p95: +pct(all, 95).toFixed(1), p99: +pct(all, 99).toFixed(1), max: +(all[all.length - 1] || 0).toFixed(1),
    single, perUrl: perOut,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
  const res = await runBench({ base: arg("base", "http://127.0.0.1:3100"), conc: Number(arg("conc", 50)), seconds: Number(arg("seconds", 20)) });
  console.log(JSON.stringify(res, null, 2));
  process.exit(0);
}
