// Emulates an iPhone and a Pixel with Playwright and checks: no horizontal scroll, manifest linked, service worker active, offline page works.
//   NODE_PATH=<where playwright is installed> node scripts/native/device-check.mjs [baseUrl]
// Playwright is NOT a project dependency (run it from any global install). Screenshots land in $SHOTS (optional).
import { createRequire } from "node:module";
const require = createRequire(process.env.PLAYWRIGHT_PATH || "/node-tools/node_modules/");
const { chromium, devices } = require("playwright");
const base = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const pages = ["/", "/shop", "/login", "/cart", "/support", "/you"];
let bad = 0;
const log = (ok, m) => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${m}`); };
const browser = await chromium.launch();
for (const name of ["iPhone 13", "Pixel 7"]) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: "allow" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  for (const p of pages) {
    await page.goto(base + p, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth }));
    log(r.sw <= r.cw + 1 && r.bw <= r.cw + 1, `${name} ${p} no horizontal scroll (scrollWidth ${r.sw} / viewport ${r.cw})`);
    if (process.env.SHOTS && p === "/") await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\s/g, "")}-home.png` });
  }
  const manifest = await page.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute("href"));
  log(manifest === "/manifest.webmanifest", `${name} manifest linked`);
  const swState = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active?.state; });
  log(swState === "activated", `${name} service worker ${swState}`);
  await page.reload(); // let the worker take control
  await ctx.setOffline(true);
  const resp = await page.goto(base + "/shop", { waitUntil: "domcontentloaded" }).catch(() => null);
  const txt = await page.textContent("body").catch(() => "");
  log(/You're offline/.test(txt ?? ""), `${name} offline navigation shows the /offline page (status ${resp?.status()})`);
  await ctx.setOffline(false);
  await ctx.close();
}
await browser.close();
console.log(bad ? `${bad} FAILED` : "All device checks passed");
process.exit(bad ? 1 : 0);
