// Emulates an iPhone and a Pixel with Playwright and checks: no horizontal scroll on key pages, manifest linked, /sw.js + /offline served.
// With SW=1 (needs a production build: the worker is production-only) it also checks that the worker activates and offline navigation shows /offline.
//   node scripts/native/device-check.mjs [baseUrl]      (Playwright is not a project dependency; set PLAYWRIGHT_PATH=<dir containing node_modules/playwright>)
//   SHOTS=<dir> saves one home screenshot per device.
import { createRequire } from "node:module";
const require = createRequire((process.env.PLAYWRIGHT_PATH || "/opt/node22/lib/node_modules") + "/");
const { chromium, devices } = require("playwright");
const base = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const pages = ["/", "/shop", "/login", "/cart", "/support", "/you"];
let bad = 0;
const log = (ok, m) => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${m}`); };
const browser = await chromium.launch();
for (const name of ["iPhone 13", "Pixel 7"]) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  // dev servers hot-reload mid-test: retry on navigation races
  const ev = async (fn) => { for (let i = 0; i < 8; i++) { try { return await page.evaluate(fn); } catch { await page.waitForTimeout(1500); } } return null; };
  const go = async (p) => { for (let i = 0; i < 4; i++) { try { return await page.goto(base + p, { waitUntil: "load" }); } catch { await page.waitForTimeout(2000); } } return null; };
  for (const p of pages) {
    await go(p);
    await page.waitForTimeout(2500);
    const r = await ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth }));
    log(!!r && r.sw <= r.cw + 1 && r.bw <= r.cw + 1, `${name} ${p} no horizontal scroll (scrollWidth ${r?.sw} / viewport ${r?.cw})`);
    if (process.env.SHOTS && p === "/") await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\s/g, "")}-home.png` });
  }
  log((await ev(() => document.querySelector('link[rel="manifest"]')?.getAttribute("href"))) === "/manifest.webmanifest", `${name} manifest linked`);
  log((await page.request.get(base + "/sw.js")).ok(), `${name} /sw.js served`);
  if (process.env.SW === "1") {
    const st = await ev(async () => (await navigator.serviceWorker.ready).active?.state);
    log(st === "activated", `${name} service worker ${st}`);
    await page.reload();
    await ctx.setOffline(true);
    await page.goto(base + "/shop", { waitUntil: "domcontentloaded" }).catch(() => null);
    log(/You're offline/.test((await page.textContent("body").catch(() => "")) ?? ""), `${name} offline navigation shows /offline`);
  }
  await ctx.close();
}
await browser.close();
console.log(bad ? `${bad} FAILED` : "All device checks passed");
process.exit(bad ? 1 : 0);
