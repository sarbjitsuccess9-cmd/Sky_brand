import { validateCode, parseTokens } from "./validate";
import type { AssetKind } from "./types";

// Builds the sandboxed preview document (iframe srcdoc, no scripts) for the editor. Pure → runs in the browser as you type.
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const BASE = `*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:var(--color-ink,#05070d);background:#fff}
.wrap{padding:20px}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.btn{background:var(--color-brand,#004099);color:#fff;border:0;padding:10px 18px;border-radius:var(--radius-xl,14px);font-weight:600}
.btn2{background:#fff;color:var(--color-brand,#004099);border:1px solid var(--color-line,#e3e8f1);padding:10px 18px;border-radius:var(--radius-xl,14px);font-weight:600}
.card{border:1px solid var(--color-line,#e3e8f1);border-radius:var(--radius-2xl,20px);padding:16px;background:#fff;box-shadow:0 8px 24px -8px rgba(5,7,13,.12)}
.night{background:var(--color-night,#070b16);color:#fff;border-radius:var(--radius-2xl,20px);padding:16px}
.muted{color:var(--color-muted,#5b6476)}.chip{display:inline-block;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:600;color:#fff}
.logo-font{font-family:Georgia,serif;font-style:normal;font-size:38px;line-height:1}
.logo-grad,.logo-grad-dark{-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;display:inline-block}
.logo-grad{background-image:linear-gradient(54deg,#004099,#24b2ff)}.logo-grad-dark{background-image:linear-gradient(54deg,#2f8cf0,#7fd3ff)}`;

const SAMPLE = `<div class="wrap"><div class="row" style="justify-content:space-between"><span class="logo-font"><span class="logo-grad" style="transform:rotate(180deg)">S</span><span class="logo-grad">ky</span><span style="font-size:.76em">-brand</span></span><button class="btn">Start your business</button></div>
<h2 style="margin:18px 0 4px">Turn your idea into a business</h2><p class="muted" style="margin:0 0 14px">Brand, documents, storefront and first orders.</p>
<div class="row"><button class="btn">Get started</button><button class="btn2">Browse the shop</button><span class="chip" style="background:var(--color-ok,#12b76a)">In stock</span><span class="chip" style="background:var(--color-sale,#e5484d)">-30%</span></div>
<div class="row" style="margin-top:16px;align-items:stretch"><div class="card" style="flex:1;min-width:140px"><b>Product card</b><p class="muted" style="margin:4px 0 0">₹1,299 · Free shipping</p></div><div class="night" style="flex:1;min-width:140px"><b>Night band</b><p style="margin:4px 0 0;opacity:.7">For dramatic sections</p></div></div>
<div class="row" style="margin-top:14px;background:var(--color-mist,#f3f6fb);padding:10px;border-radius:var(--radius-xl,14px)"><span class="logo-font"><span class="logo-grad-dark" style="background:#070b16;padding:4px 10px;border-radius:10px">Sky-brand (dark)</span></span></div></div>`;

function tokenCss(code: string): string {
  const t = parseTokens(code);
  const d: string[] = [];
  for (const [k, v] of Object.entries(t.colors ?? {})) d.push(`--color-${k}:${v}`);
  for (const [k, v] of Object.entries(t.radius ?? {})) d.push(`--radius-${k}:${v}`);
  return d.length ? `:root{${d.join(";")}}` : "";
}

function templateDoc(code: string): string {
  let c: Record<string, string> = {};
  try { c = JSON.parse(code) as Record<string, string>; } catch { return ""; }
  const r = { none: "0", sm: "6px", md: "10px", lg: "16px", xl: "24px" }[c.radius ?? "md"] ?? "10px";
  return `<div style="background:${esc(c.bg ?? "#fff")};color:${esc(c.ink ?? "#000")};min-height:100vh;font-family:system-ui">
<div style="display:flex;justify-content:space-between;padding:14px 20px;border-bottom:1px solid ${esc(c.soft ?? "#eee")}"><b>Your Brand</b><span>Shop · Story · Contact</span></div>
<div style="padding:30px 20px;background:${esc(c.soft ?? "#f3f6fb")}"><small style="color:${esc(c.accent ?? "#00f")}">${esc(c.hero ?? "hero")} hero</small><h1 style="margin:6px 0">Beautiful things, made with care</h1><button style="background:${esc(c.accent ?? "#00f")};color:${esc(c.bg ?? "#fff")};border:0;padding:10px 18px;border-radius:${r}">Shop now</button></div>
<div style="display:flex;gap:10px;padding:20px">${[1, 2, 3].map(() => `<div style="flex:1;border:1px solid ${esc(c.soft ?? "#eee")};border-radius:${r};padding:12px">Product<br><b style="color:${esc(c.accent ?? "#00f")}">₹999</b></div>`).join("")}</div></div>`;
}

/** Returns the srcdoc, or null when there is nothing visual to show for this kind. */
export function previewDoc(kind: AssetKind, lang: "json" | "css", code: string): string | null {
  if (validateCode(kind, lang, code)) return null; // errors are shown in the editor instead
  if (kind === "template") return `<!doctype html><meta charset="utf-8"><body style="margin:0">${templateDoc(code)}`;
  if (kind === "tokens") return `<!doctype html><meta charset="utf-8"><style>${BASE}${tokenCss(code)}</style>${SAMPLE}`;
  if (lang === "css") return `<!doctype html><meta charset="utf-8"><style>${BASE}\n${code}</style>${SAMPLE}`;
  return null;
}
