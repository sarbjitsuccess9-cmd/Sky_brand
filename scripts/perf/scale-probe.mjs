// "Single user" page timings (median of N sequential requests) against a running production server — used with the scale
// database (scripts/perf/scale-db.sh), where unindexed queries take seconds instead of milliseconds.
//   node --env-file=.env.local scripts/perf/scale-probe.mjs --base http://127.0.0.1:3152 --n 3 --out file.json
import { writeFileSync } from "node:fs";
import { SCENARIOS } from "./scenarios.mjs";
import { mintCookies, makeClient, pct } from "./bench.mjs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("base", "http://127.0.0.1:3100");
const N = Number(arg("n", 3));
const cookies = await mintCookies();
const get = makeClient(base, 2);
const out = {};
const html = await new Promise((res) => import("node:http").then((h) => h.get(new URL("/shop", base), (m) => { let b = ""; m.on("data", (c) => (b += c)); m.on("end", () => res(b)); })));
const slugs = { product: (html.match(/href="\/shop\/p\/([^"?#]+)"/) || [])[1], category: (html.match(/href="\/shop\/category\/([^"?#]+)"/) || [])[1] };
for (const s of SCENARIOS) {
  if (s.role && !cookies[s.role]) continue;
  const path = s.path.replace("{product}", slugs.product).replace("{category}", slugs.category);
  const t = [];
  let status = 0;
  for (let i = 0; i < N; i++) { const r = await get(path, cookies[s.role]); t.push(r.ms); status = r.status; }
  t.sort((a, b) => a - b);
  out[s.name] = { status, p50: +pct(t, 50).toFixed(0), max: +t[t.length - 1].toFixed(0) };
  console.log(`${s.name.padEnd(20)} ${status} median ${out[s.name].p50} ms (max ${out[s.name].max})`);
}
if (arg("out", "")) writeFileSync(arg("out", ""), JSON.stringify(out, null, 1));
process.exit(0);
