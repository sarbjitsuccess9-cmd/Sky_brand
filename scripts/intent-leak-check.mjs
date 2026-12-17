// Round 8 · I — cached-page leak check for the intent / personalisation work.
// Usage: node --env-file=.env.local scripts/intent-leak-check.mjs [http://127.0.0.1:3460]
// Asserts, against a running PRODUCTION server (`next start`), that the public pages serve byte-identical HTML to a visitor and to two
// different signed-in users (shopper, entrepreneur), that `?as=` does not change server HTML, that no personal string appears, that the
// pages are cacheable, and that /api/me (the only per-user answer) really does differ per cookie (so the test cookies are valid).
import http from "node:http";
import { createHash } from "node:crypto";
import mysql from "mysql2/promise";
import { SignJWT } from "jose";

const base = process.argv[2] || "http://127.0.0.1:3460";
const u = new URL(base);
const secret = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me");
const db = await mysql.createConnection({ host: process.env.DB_HOST ?? "127.0.0.1", port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER ?? "root", password: process.env.DB_PASSWORD ?? process.env.DB_PASS ?? "", database: process.env.DB_NAME ?? "skybrand" });

async function mint(role, email, sql) {
  const [rows] = await db.query(sql, [email]);
  if (!rows[0]) throw new Error(`no ${role} row for ${email}`);
  const tok = await new SignJWT({ uid: Number(rows[0].id), role, name: String(rows[0].name), email }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(secret);
  return { role, email, name: String(rows[0].name), cookie: `sky_session=${tok}; sky_u=1` };
}
const shopper = await mint("customer", "rhea.khanna@example.in", "SELECT id, CONCAT_WS(' ', firstname, lastname) AS name FROM client_list WHERE email = ?");
const founder = await mint("entrepreneur", "meera@halodecor.in", "SELECT id, COALESCE(NULLIF(business_name,''), email) AS name FROM eb_vendor_list WHERE email = ?");
await db.end();

const get = (path, cookie) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: u.hostname, port: u.port, path, headers: { cookie: cookie || "", "accept-encoding": "identity", "user-agent": "sky-leak-check" } }, (res) => {
      const parts = [];
      res.on("data", (c) => parts.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts).toString("utf8") }));
    });
    req.on("error", reject);
    req.end();
  });
const sha = (s) => createHash("sha1").update(s).digest("hex").slice(0, 10);

let fail = 0;
const ok = (c, msg) => { console.log(`${c ? "PASS" : "FAIL"}  ${msg}`); if (!c) fail++; };

const PAGES = ["/", "/you", "/ideas", "/services", "/business/online-general-store", "/ideas/home-kitchen-meal-boxes", "/faq"];
for (const p of PAGES) {
  const [v, s, f, vAs] = await Promise.all([get(p), get(p, shopper.cookie), get(p, founder.cookie), get(`${p}${p.includes("?") ? "&" : "?"}as=b2b`)]);
  if (v.status !== 200) { ok(false, `${p}: visitor status ${v.status}`); continue; }
  ok(v.body === s.body && v.body === f.body, `${p}: visitor = shopper = founder HTML (${sha(v.body)} ${sha(s.body)} ${sha(f.body)}, ${v.body.length} bytes)`);
  ok(vAs.body === v.body, `${p}: ?as=b2b does not change server HTML`);
  const secrets = [shopper.name, shopper.email, founder.email, founder.name].filter((x) => x && x.length > 3);
  const leaked = secrets.filter((x) => v.body.includes(x) || s.body.includes(x) || f.body.includes(x));
  // a founder's public business name can legitimately appear in public content; flag emails always, names only if they differ between users
  ok(!leaked.some((x) => x.includes("@")), `${p}: no email address in HTML${leaked.length ? ` (names seen in public content: ${leaked.filter((x) => !x.includes("@")).join(", ")})` : ""}`);
  ok(!("set-cookie" in s.headers), `${p}: no Set-Cookie`);
  const cc = String(v.headers["cache-control"] || "");
  ok(/s-maxage=\d+/.test(cc), `${p}: cacheable (${cc || "no cache-control"})`);
}

const r1 = await get("/api/intent/recs?c=1,2,3");
const r2 = await get("/api/intent/recs?c=1,2,3", shopper.cookie);
const r3 = await get("/api/intent/recs?c=3,2,1", founder.cookie);
ok(r1.status === 200 && r1.body === r2.body && r1.body === r3.body, `/api/intent/recs: same answer for visitor and both users, any category order (${r1.body.length} bytes)`);
ok(/s-maxage/.test(String(r1.headers["cache-control"])), `/api/intent/recs: CDN-cacheable (${r1.headers["cache-control"]})`);
ok(!/rhea|meera/i.test(r1.body), "/api/intent/recs: no user strings");
const bad = await get("/api/intent/recs?c=1;DROP,../../x,-5,abc");
ok(bad.status === 200 && JSON.parse(bad.body).products.length === 0, "/api/intent/recs: junk category ids ignored");

const me0 = JSON.parse((await get("/api/me")).body);
const me1 = JSON.parse((await get("/api/me", shopper.cookie)).body);
const me2 = JSON.parse((await get("/api/me", founder.cookie)).body);
ok(me0.session === null && me1.session?.email === shopper.email && me2.session?.email === founder.email, "/api/me answers per cookie (test cookies are valid) and is the only personal endpoint");

console.log(fail ? `\n${fail} check(s) FAILED` : "\nAll checks passed");
process.exit(fail ? 1 : 0);
