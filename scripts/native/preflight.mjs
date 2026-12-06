// Pre-flight before building the Android / iOS app (and a Lighthouse-style PWA check).
//   node scripts/native/preflight.mjs [https://your-domain]      (default: CAP_SERVER_URL, else APP_URL, else http://localhost:3000)
// FAIL = fix before you ship. WARN = fine for local development, fix before store submission. Exit code 1 only on FAIL.
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..", "..");
const base = (process.argv[2] || process.env.CAP_SERVER_URL || process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const prod = /^https:\/\//.test(base) && !/localhost|10\.0\.2\.2|127\.0\.0\.1/.test(base);
let fails = 0, warns = 0;
const out = (lvl, msg) => { if (lvl === "FAIL") fails++; if (lvl === "WARN") warns++; console.log(`${lvl.padEnd(4)}  ${msg}`); };
const ok = (c, msg, lvl = "FAIL") => out(c ? "PASS" : lvl, msg);
const get = async (p, init) => { try { return await fetch(base + p, { signal: AbortSignal.timeout(60000), ...init }); } catch { return null; } };

console.log(`Checking ${base}\n`);
ok(prod, "server URL is public https (required by Play Store / App Store)", prod ? "FAIL" : "WARN");

// 1. Manifest
const man = await get("/manifest.webmanifest");
let m = null;
try { m = man?.ok ? await man.json() : JSON.parse(await readFile(path.join(root, "public/manifest.webmanifest"), "utf8")); } catch {}
ok(!!m, "manifest.webmanifest is valid JSON");
if (m) {
  for (const k of ["name", "short_name", "start_url", "display", "background_color", "theme_color", "icons"]) ok(m[k], `manifest has ${k}`);
  ok(m.display === "standalone", "manifest display = standalone");
  const icons = m.icons ?? [];
  const has = (size, purpose) => icons.some((i) => i.sizes === size && (i.purpose ?? "any").includes(purpose));
  ok(has("192x192", "any") && has("512x512", "any"), "icons 192 + 512 (any)");
  ok(has("192x192", "maskable") && has("512x512", "maskable"), "icons 192 + 512 (maskable)");
  ok((m.shortcuts ?? []).length >= 3, "manifest shortcuts", "WARN");
  for (const i of icons.filter((x) => x.src.endsWith(".png"))) {
    try {
      const meta = await sharp(path.join(root, "public", i.src)).metadata();
      ok(`${meta.width}x${meta.height}` === i.sizes, `${i.src} is really ${i.sizes}`);
    } catch { out("FAIL", `${i.src} missing on disk`); }
  }
}
ok((await get("/icons/apple-touch-icon.png"))?.ok, "apple-touch-icon.png served");

// 2. Service worker + offline page
const sw = await get("/sw.js");
ok(sw?.ok && /javascript/.test(sw.headers.get("content-type") ?? ""), "/sw.js served as JavaScript");
const off = await get("/offline");
ok(off?.ok && /offline/i.test(await off.text()), "/offline fallback page served");
const swSrc = await readFile(path.join(root, "public/sw.js"), "utf8");
ok(/OFFLINE_URL/.test(swSrc) && /startsWith\("\/api\/"\)/.test(swSrc), "service worker precaches /offline and never caches /api");
const home = await get("/");
ok(home?.ok && /name="viewport"[^>]*viewport-fit=cover/.test(await home.text()), "home page has viewport-fit=cover");

// 3. API
const cfg = await get("/api/v1/config");
const cj = cfg?.ok ? await cfg.json().catch(() => null) : null;
ok(cj?.data?.update, "GET /api/v1/config reachable (force-update info present)");
ok(cj?.data?.stores?.android || cj?.data?.stores?.ios, "store links set in Admin → App settings → Mobile app", "WARN");
ok((await get("/api/v1/me"))?.status === 401, "GET /api/v1/me answers 401 without a token");

// 4. Deep-link association files
const al = await get("/.well-known/assetlinks.json");
const alj = al?.ok ? await al.json().catch(() => null) : null;
ok(Array.isArray(alj), "/.well-known/assetlinks.json served");
ok(alj && !JSON.stringify(alj).includes("REPLACE_WITH"), "assetlinks has a real SHA-256 fingerprint (env ANDROID_CERT_SHA256)", "WARN");
const aa = await get("/.well-known/apple-app-site-association");
const aaj = aa?.ok ? await aa.json().catch(() => null) : null;
ok(aaj?.applinks, "/.well-known/apple-app-site-association served (application/json)");
ok(aaj && !JSON.stringify(aaj).includes("REPLACE_WITH") && /json/.test(aa.headers.get("content-type") ?? ""), "AASA has a real Team ID (env APPLE_TEAM_ID)", "WARN");

// 5. Store listing URLs
ok((await get("/support"))?.ok, "support page (use /support#privacy as the privacy-policy URL and /programs as the data-deletion URL)");
ok((await get("/programs"))?.ok, "/programs reachable (account / data deletion request flow)", "WARN");

// 6. Capacitor config
const cc = await readFile(path.join(root, "capacitor.config.ts"), "utf8");
ok(/appId: process\.env\.CAP_APP_ID \|\| "[a-z0-9.]+"/.test(cc), "capacitor.config.ts has an appId");
ok(!!process.env.CAP_SERVER_URL, "CAP_SERVER_URL is set in this shell (otherwise the emulator default http://10.0.2.2:3000 is baked in)", "WARN");
for (const f of ["icon-only.png", "icon-foreground.png", "icon-background.png", "splash.png"]) {
  try { await readFile(path.join(root, "capacitor/assets", f)); out("PASS", `capacitor/assets/${f}`); } catch { out("FAIL", `capacitor/assets/${f} missing — run npm run native:icons`); }
}
console.log(`\n${fails} fail, ${warns} warn`);
process.exit(fails ? 1 : 0);
