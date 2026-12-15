// Text layout shared by the editor (SVG), the PNG renderer and the PDF exporter — one wrap algorithm so the page you see is the PDF you get.
import { applyTransform, type TextEl } from "../types";
import { fontDef, fontFile, devaFile } from "./fontDefs";

export type FontStyle = { font: string; bold: boolean; italic: boolean; size: number };
export type Measure = (text: string, f: FontStyle, letterSpacing: number) => number;
export type Line = { text: string; x: number; y: number; w: number };
export type Laid = { lines: Line[]; size: number; lineH: number; textH: number; overflowX: boolean };

export const ASCENT = 0.8; // baseline offset inside a line box, as a fraction of the font size — identical in every renderer

// ---------- browser fonts ----------
const registered = new Map<string, Promise<void>>();
let fontTick = 0;
const listeners = new Set<() => void>();
export const onFontsLoaded = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const fontsVersion = () => fontTick;

function face(family: string, url: string, weight: 400 | 700, style: "normal" | "italic") {
  const key = `${family}|${weight}|${style}`;
  if (registered.has(key)) return registered.get(key)!;
  const p = (async () => {
    try {
      const f = new FontFace(family, `url(${url})`, { weight: String(weight), style });
      await f.load();
      document.fonts.add(f);
    } catch {
      /* a missing face just falls back to the next family in the stack */
    }
  })();
  registered.set(key, p);
  return p;
}

/** Loads every face of a bundled font (and the ₹ / Devanagari fallbacks). Resolves when the browser can draw and measure it. */
export async function ensureFont(key: string): Promise<void> {
  if (typeof document === "undefined") return;
  const before = registered.size;
  const d = fontDef(key);
  const jobs: Promise<void>[] = [face("PD deva", devaFile(400), 400, "normal"), face("PD deva", devaFile(700), 700, "normal")];
  const stem = d.stem ?? (d.key === "times" ? "lora" : "inter");
  jobs.push(face(`PD ${stem} ext`, fontFile(stem, "ext", 400, false), 400, "normal"), face(`PD ${stem} ext`, fontFile(stem, "ext", 700, false), 700, "normal"));
  if (d.stem) {
    jobs.push(face(`PD ${d.stem}`, fontFile(d.stem, "latin", 400, false), 400, "normal"), face(`PD ${d.stem}`, fontFile(d.stem, "latin", 700, false), 700, "normal"));
    if (d.italic) jobs.push(face(`PD ${d.stem}`, fontFile(d.stem, "latin", 400, true), 400, "italic"), face(`PD ${d.stem}`, fontFile(d.stem, "latin", 700, true), 700, "italic"));
  }
  await Promise.all(jobs);
  if (registered.size !== before) {
    fontTick++;
    listeners.forEach((l) => l());
  }
}

export const cssFont = (f: FontStyle) => `${f.italic ? "italic " : ""}${f.bold ? 700 : 400} ${f.size}px ${fontDef(f.font).css}, sans-serif`;
export const cssFamily = (key: string) => `${fontDef(key).css}, sans-serif`;

let ctx: CanvasRenderingContext2D | null = null;
/** Measures text with the real browser font (canvas), including letter spacing. */
export const canvasMeasure: Measure = (text, f, ls) => {
  if (!ctx) ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return text.length * f.size * 0.55;
  ctx.font = cssFont({ ...f, size: 100 });
  const w = (ctx.measureText(text).width * f.size) / 100; // measured at 100px and scaled: stable at tiny sizes
  return w + ls * [...text].length;
};

// ---------- layout ----------
function wrapPara(para: string, maxW: number, m: (s: string) => number): string[] {
  if (!para) return [""];
  const words = para.split(/(\s+)/); // keep the spaces
  const out: string[] = [];
  let line = "";
  for (const wd of words) {
    if (!wd) continue;
    const tryLine = line + wd;
    if (m(tryLine.trimEnd()) <= maxW || !line.trim()) {
      line = tryLine;
      // a single word longer than the box: break it by characters
      if (m(line.trimEnd()) > maxW && !/\s/.test(line.trim())) {
        let cur = "";
        for (const ch of [...line]) {
          if (cur && m(cur + ch) > maxW) { out.push(cur); cur = ch; } else cur += ch;
        }
        line = cur;
      }
    } else {
      out.push(line.trimEnd());
      line = /^\s+$/.test(wd) ? "" : wd;
    }
  }
  out.push(line.trimEnd());
  return out;
}

export function layoutText(el: TextEl, text: string, measure: Measure): Laid {
  const t = applyTransform(text, el.textTransform);
  const boxW = Math.max(1, el.w - 2 * el.pad);
  const boxH = Math.max(1, el.h - 2 * el.pad);
  const build = (size: number) => {
    const m = (s: string) => measure(s, { font: el.font, bold: el.bold, italic: el.italic, size }, el.letterSpacing);
    const paras = t.split(/\r?\n/);
    const lines = el.fit === "single" ? [paras.join(" ")] : paras.flatMap((p) => wrapPara(p, boxW, m));
    const widths = lines.map((l) => m(l));
    const lineH = size * el.lineHeight;
    return { lines, widths, lineH, textH: lineH * lines.length, maxW: Math.max(0, ...widths) };
  };
  let size = el.size;
  let r = build(size);
  if (el.fit !== "wrap") {
    while (size > 4 && ((el.fit === "single" && r.maxW > boxW) || (el.fit === "shrink" && (r.textH > boxH || r.maxW > boxW + 0.5)))) {
      size = Math.max(4, size - Math.max(0.25, size * 0.03));
      r = build(size);
    }
  }
  const startY = el.pad + (el.vAlign === "middle" ? (boxH - r.textH) / 2 : el.vAlign === "bottom" ? boxH - r.textH : 0);
  const lines: Line[] = r.lines.map((s, i) => {
    const w = r.widths[i]!;
    const x = el.align === "center" ? el.pad + (boxW - w) / 2 : el.align === "right" ? el.pad + boxW - w : el.pad;
    return { text: s, x, y: startY + i * r.lineH + (r.lineH - size) / 2 + size * ASCENT, w };
  });
  return { lines, size, lineH: r.lineH, textH: r.textH, overflowX: r.maxW > boxW + 0.5 };
}

const cache = new Map<string, Laid>();
/** Memoised layout (key = everything that changes the result). Cleared when fonts finish loading. */
export function layoutCached(el: TextEl, text: string, measure: Measure = canvasMeasure): Laid {
  const key = `${fontTick}|${el.font}|${el.bold}|${el.italic}|${el.size}|${el.w}|${el.h}|${el.pad}|${el.align}|${el.vAlign}|${el.fit}|${el.lineHeight}|${el.letterSpacing}|${el.textTransform}|${text}`;
  let v = cache.get(key);
  if (!v) {
    v = layoutText(el, text, measure);
    if (cache.size > 800) cache.clear();
    cache.set(key, v);
  }
  return v;
}
