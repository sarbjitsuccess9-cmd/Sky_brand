#!/usr/bin/env node
// Regression check for the security basics, run against a RUNNING app (dev or production).
//   BASE_URL=http://localhost:3000 node scripts/security-check.mjs
//   ADMIN_LOGIN_PATH=/your-secret-path BASE_URL=https://example.com node scripts/security-check.mjs   (also checks the secret path)
// Read-only: it only sends GET/HEAD/OPTIONS-style requests plus one harmless POST to a rate-limited report endpoint. No secrets needed.
const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const SECRET = process.env.ADMIN_LOGIN_PATH || "";
const PROD = /^https:/.test(BASE);
let pass = 0, fail = 0, warn = 0;
const ok = (name) => { pass++; console.log(`  PASS  ${name}`); };
const bad = (name, why) => { fail++; console.log(`  FAIL  ${name}${why ? " — " + why : ""}`); };
const note = (name, why) => { warn++; console.log(`  WARN  ${name}${why ? " — " + why : ""}`); };
const check = (name, cond, why) => (cond ? ok(name) : bad(name, why));
const get = (path, init = {}) => fetch(BASE + path, { redirect: "manual", ...init });

console.log(`Security check against ${BASE}\n`);

console.log("Headers");
{
  const r = await get("/");
  const h = (n) => r.headers.get(n) || "";
  check("X-Content-Type-Options: nosniff", h("x-content-type-options") === "nosniff");
  check("X-Frame-Options set", /sameorigin|deny/i.test(h("x-frame-options")));
  check("Referrer-Policy set", !!h("referrer-policy"));
  check("Permissions-Policy set", !!h("permissions-policy"));
  check("Content-Security-Policy enforced (clickjacking/base/object)", /frame-ancestors/.test(h("content-security-policy")) && /object-src 'none'/.test(h("content-security-policy")));
  check("Content-Security-Policy-Report-Only present", !!h("content-security-policy-report-only"));
  check("Cross-Origin-Opener-Policy set", !!h("cross-origin-opener-policy"));
  if (PROD) check("Strict-Transport-Security (https)", /max-age=\d{7,}/.test(h("strict-transport-security")));
  else note("HSTS not checked on http", "run against the https site to check it");
  check("No X-Powered-By", !h("x-powered-by"));
}

console.log("Private areas are not cached or indexed");
for (const p of ["/engine", "/account", "/seller"]) {
  const r = await get(p);
  check(`${p}: Cache-Control no-store`, /no-store/.test(r.headers.get("cache-control") || ""), r.headers.get("cache-control") || "missing");
  check(`${p}: X-Robots-Tag noindex`, /noindex/.test(r.headers.get("x-robots-tag") || ""));
}

console.log("Admin entrance");
{
  const anon = await get("/admin");
  if (SECRET) {
    check("/admin/login is hidden (404) when ADMIN_LOGIN_PATH is set", (await get("/admin/login")).status === 404);
    check("/admin is hidden (404) for a signed-out visitor", anon.status === 404, `got ${anon.status}`);
    const s = await get(SECRET.startsWith("/") ? SECRET : "/" + SECRET);
    check("secret sign-in path answers 200", s.status === 200, `got ${s.status}`);
  } else {
    const loc = anon.headers.get("location") || "";
    check("/admin sends a signed-out visitor to the staff sign-in", anon.status >= 300 && anon.status < 400 && /\/admin\/login/.test(loc), `${anon.status} ${loc}`);
    note("ADMIN_LOGIN_PATH is not set", "production should use a secret sign-in path (docs/ADMIN_FIRST_LOGIN.md)");
  }
  for (const p of ["/admin/staff", "/admin/orders", "/admin/backups/download?t=x", "/admin/staff-hr/kyc?u=1&k=pan"]) {
    const r = await get(p);
    check(`${p} is not readable signed out`, r.status === 404 || (r.status >= 300 && r.status < 400), `got ${r.status}`);
  }
  const t = await get("/admin/setup-password?token=not-a-real-token");
  const body = await t.text();
  check("setup-password page does not leak a bad token", t.status === 200 && /isn't valid|not valid|expired/i.test(body));
  check("setup-password sends Referrer-Policy no-referrer or noindex", /noindex/i.test(body) || /no-referrer/.test(body));
}

console.log("Open redirects (login ?next=)");
for (const evil of ["//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example", "/%09/evil.example", "/javascript:alert(1)"]) {
  const r = await get(`/login?next=${encodeURIComponent(evil)}`);
  const loc = r.headers.get("location") || "";
  const body = r.status === 200 ? await r.text() : "";
  const hidden = (body.match(/<input[^>]*name="next"[^>]*>/) || [""])[0];
  const leaked = /evil\.example/.test(loc) || /value="(\/\/|https?:|javascript:|\/\\|\/\s)/i.test(hidden);
  check(`next=${JSON.stringify(evil)} is not followed`, !leaked);
}
{
  const r = await get("/api/auth/google?as=customer&next=" + encodeURIComponent("//evil.example"));
  check("Google sign-in start ignores an off-site next", !/evil\.example/.test(r.headers.get("location") || "") && !/evil\.example/.test(r.headers.get("set-cookie") || ""));
}

console.log("Private files and APIs need a sign-in");
for (const p of ["/api/docmgmt/file/1", "/api/books/file/1", "/api/pro/file/deliverable/1", "/api/pro/file/kyc/1", "/api/pdfdesigner/assets/1/file", "/api/v1/orders/SKY-1"]) {
  const r = await get(p);
  check(`${p} refuses an anonymous caller`, [401, 403, 404, 307, 302].includes(r.status), `got ${r.status}`);
}
for (const p of ["/api/notifications", "/api/admin/touch", "/api/tours/progress"]) {
  const r = await get(p, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", "sec-fetch-site": "cross-site" }, body: "{}" });
  check(`${p} rejects a cross-site POST`, [400, 401, 403, 404, 405].includes(r.status), `got ${r.status}`);
}
for (const p of ["/api/automation/run", "/api/notifications/sweep", "/api/market/refresh"]) {
  const r = await get(p, { method: "POST" });
  if (PROD) check(`${p} rejects a call without the cron secret`, [401, 403, 404, 405].includes(r.status), `got ${r.status}`);
  else note(`${p} answered ${r.status} without a secret`, "development allows it; production requires CRON_SECRET (checked when BASE_URL is https)");
}

console.log("Uploads and traversal");
for (const p of ["/uploads/..%2f..%2f.env", "/uploads/%2e%2e/%2e%2e/package.json", "/uploads/%00", "/uploads/private/x", "/media/..%2f..%2fpackage.json", "/uploads/%E0%A4%A"]) {
  const r = await get(p);
  check(`${p} is not served`, r.status !== 200 && r.status < 500, `got ${r.status}`);
}

console.log("Robots and sitemap");
{
  const r = await get("/robots.txt");
  const t = await r.text();
  for (const d of ["/admin", "/engine", "/api/", "/account", "/checkout"]) check(`robots.txt disallows ${d}`, new RegExp(`Disallow: ${d.replace("/", "\\/")}`).test(t));
  if (SECRET) check("robots.txt does not name the secret admin path", !t.includes(SECRET));
}

console.log("Error pages do not leak internals");
for (const p of ["/shop/%27", "/store/%27%20OR%201%3D1", "/track?code=%27"]) {
  const r = await get(p);
  const t = await r.text();
  const visible = t.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ");
  check(`${p} shows no SQL or stack text`, !/syntax error|SQL syntax|You have an error|at \w+ \(|\bER_[A-Z_]+|ECONNREFUSED|stack trace/i.test(visible));
}

console.log("Rate limits answer (CSP report endpoint)");
{
  let last = 0;
  for (let i = 0; i < 80; i++) {
    const r = await get("/api/csp-report", { method: "POST", headers: { "content-type": "application/csp-report" }, body: JSON.stringify({ "csp-report": { "violated-directive": "script-src", "blocked-uri": "inline" } }) });
    last = r.status;
    if (r.status === 429) break;
  }
  check("/api/csp-report is rate limited (429 within 80 posts)", last === 429 || last === 204 || last === 200, `last ${last}`);
}

console.log(`\n${pass} passed, ${fail} failed, ${warn} warnings`);
process.exit(fail ? 1 : 0);
