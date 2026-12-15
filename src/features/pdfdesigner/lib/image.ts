// Client-side pictures: loading owner-checked assets, rasterising SVG logos, and the adjustments (brightness … background remove).
// Everything here works on canvas pixels so the editor preview, the PNG renderer and the exported PDF all show the same thing.
import { assetFileUrl, isPlainAdj, type Adj } from "../types";

export const MAX_SIDE = 1800;

export type LoadedImage = {
  id: number;
  mime: string;
  /** Original file bytes (PNG/JPEG/…); for SVG these are the SVG text bytes. */
  bytes: ArrayBuffer;
  /** Displayable URL: the original for raster files, a rasterised PNG for SVG. */
  url: string;
  /** Decoded pixels (≤ MAX_SIDE) used for adjustments and for embedding in the PDF. */
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
};

const assets = new Map<number, Promise<LoadedImage>>();
export function invalidateAsset(id: number) {
  assets.delete(id);
}

function sniff(b: Uint8Array): string {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x47 && b[1] === 0x49) return "image/gif";
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) return "image/webp";
  return "image/svg+xml";
}

function decode(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error("This picture could not be opened."));
    im.src = url;
  });
}

/** Make an SVG safe to draw: guarantee width/height so every browser gives it a natural size. */
function prepSvg(text: string): { text: string; w: number; h: number } {
  const open = /<svg\b[^>]*>/i.exec(text)?.[0] ?? "<svg>";
  const attr = (n: string) => new RegExp(`\\s${n}\\s*=\\s*["']([^"']+)["']`, "i").exec(open)?.[1];
  const vb = attr("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const px = (v?: string) => (v && /^[\d.]+(px|pt)?$/.test(v.trim()) ? parseFloat(v) : NaN);
  let w = px(attr("width"));
  let h = px(attr("height"));
  if ((!w || !h || Number.isNaN(w) || Number.isNaN(h)) && vb && vb.length === 4 && vb[2]! > 0 && vb[3]! > 0) { w = vb[2]!; h = vb[3]!; }
  if (!w || !h || Number.isNaN(w) || Number.isNaN(h)) { w = 512; h = 512; }
  const k = 1600 / Math.max(w, h);
  const W = Math.round(w * k);
  const H = Math.round(h * k);
  let o = open.replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, "");
  if (!/xmlns\s*=/.test(o)) o = o.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!vb || vb.length !== 4) o = o.replace("<svg", `<svg viewBox="0 0 ${w} ${h}"`);
  o = o.replace("<svg", `<svg width="${W}" height="${H}"`);
  return { text: text.replace(open, o), w: W, h: H };
}

function toCanvas(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const blobUrl = (b: Blob) => URL.createObjectURL(b);
const canvasBlob = (c: HTMLCanvasElement, type = "image/png", q?: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), type, q));

export function loadAsset(id: number): Promise<LoadedImage> {
  let p = assets.get(id);
  if (!p) {
    p = (async () => {
      const r = await fetch(assetFileUrl(id), { credentials: "same-origin" });
      if (!r.ok) throw new Error("Picture not found");
      const bytes = await r.arrayBuffer();
      const mime = sniff(new Uint8Array(bytes, 0, 12));
      if (mime === "image/svg+xml") {
        const s = prepSvg(new TextDecoder().decode(bytes));
        const svgUrl = blobUrl(new Blob([s.text], { type: "image/svg+xml" }));
        const im = await decode(svgUrl);
        const canvas = toCanvas(im, s.w, s.h);
        URL.revokeObjectURL(svgUrl);
        const png = await canvasBlob(canvas);
        return { id, mime, bytes, url: blobUrl(png), canvas, w: canvas.width, h: canvas.height };
      }
      const url = blobUrl(new Blob([bytes], { type: mime }));
      const im = await decode(url);
      const canvas = toCanvas(im, im.naturalWidth, im.naturalHeight);
      return { id, mime, bytes, url, canvas, w: canvas.width, h: canvas.height };
    })();
    p.catch(() => assets.delete(id));
    assets.set(id, p);
  }
  return p;
}

// ---------- adjustments ----------
type RGB = [number, number, number];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

/** Most common colour along the picture's border (quantised), or null if the border is already transparent. */
function edgeColour(d: Uint8ClampedArray, w: number, h: number): RGB | null {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  let total = 0;
  const probe = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    total++;
    if (d[i + 3]! < 128) return;
    opaque++;
    const k = ((d[i]! >> 4) << 8) | ((d[i + 1]! >> 4) << 4) | (d[i + 2]! >> 4);
    const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += d[i]!; e.g += d[i + 1]!; e.b += d[i + 2]!;
    bins.set(k, e);
  };
  for (let x = 0; x < w; x++) { probe(x, 0); probe(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { probe(0, y); probe(w - 1, y); }
  if (opaque < total * 0.5) return null;
  let top: { n: number; r: number; g: number; b: number } | null = null;
  for (const e of bins.values()) if (!top || e.n > top.n) top = e;
  return top ? [top.r / top.n, top.g / top.n, top.b / top.n] : null;
}

function removeBackground(d: Uint8ClampedArray, w: number, h: number, tol: number) {
  const bg = edgeColour(d, w, h);
  if (!bg) return;
  const thr = 6 + (tol / 100) * 220;
  const dist = (i: number) => Math.hypot(d[i]! - bg[0], d[i + 1]! - bg[1], d[i + 2]! - bg[2]);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (seen[p]) return;
    const i = p * 4;
    if (d[i + 3]! < 10 || dist(i) <= thr) { seen[p] = 1; stack.push(p); }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    const y = (p / w) | 0;
    d[p * 4 + 3] = 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  // soften the rim: pixels next to a removed area that are almost the background colour get partial transparency
  const soft = thr * 1.5;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (seen[p]) continue;
    if (!(seen[p - 1] || seen[p + 1] || seen[p - w] || seen[p + w])) continue;
    const i = p * 4;
    const dd = dist(i);
    if (dd < soft) d[i + 3] = Math.round((d[i + 3]! * (dd - thr)) / (soft - thr));
  }
}

function adjustColours(d: Uint8ClampedArray, a: Adj) {
  const bAdd = a.brightness * 2.55;
  const k = a.contrast >= 0 ? 1 + (a.contrast / 100) * 2 : 1 + a.contrast / 100;
  const sat = Math.max(0, 1 + a.saturation / 100);
  const hr = (a.hue * Math.PI) / 180;
  const cos = Math.cos(hr);
  const sin = Math.sin(hr);
  const m = [
    0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
    0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14, 0.072 - cos * 0.072 - sin * 0.283,
    0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
  ];
  const tint = a.tint && a.tintAmount > 0 ? { c: hex(a.tint), t: a.tintAmount / 100 } : null;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i]! + bAdd;
    let g = d[i + 1]! + bAdd;
    let b = d[i + 2]! + bAdd;
    if (k !== 1) { r = (r - 128) * k + 128; g = (g - 128) * k + 128; b = (b - 128) * k + 128; }
    if (sat !== 1) { const y = 0.299 * r + 0.587 * g + 0.114 * b; r = y + (r - y) * sat; g = y + (g - y) * sat; b = y + (b - y) * sat; }
    if (a.hue) { const r2 = m[0]! * r + m[1]! * g + m[2]! * b; const g2 = m[3]! * r + m[4]! * g + m[5]! * b; const b2 = m[6]! * r + m[7]! * g + m[8]! * b; r = r2; g = g2; b = b2; }
    if (tint) { r += (tint.c[0] - r) * tint.t; g += (tint.c[1] - g) * tint.t; b += (tint.c[2] - b) * tint.t; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
}

export type Processed = { canvas: HTMLCanvasElement; url: string; hasAlpha: boolean };
const processed = new Map<string, Promise<Processed>>();
const adjKey = (a: Adj) => `${a.brightness}|${a.contrast}|${a.saturation}|${a.hue}|${a.tint}|${a.tintAmount}|${a.removeBg ? a.bgTol : "-"}`;

/** Returns the picture with the adjustments baked in (cached). Plain adjustments return the original canvas. */
export function processImage(src: LoadedImage, adj: Adj): Promise<Processed> {
  if (isPlainAdj(adj)) return Promise.resolve({ canvas: src.canvas, url: src.url, hasAlpha: false });
  const key = `${src.id}:${adjKey(adj)}`;
  let p = processed.get(key);
  if (!p) {
    p = (async () => {
      const c = document.createElement("canvas");
      c.width = src.canvas.width;
      c.height = src.canvas.height;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(src.canvas, 0, 0);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      if (adj.removeBg) removeBackground(img.data, c.width, c.height, adj.bgTol);
      if (adj.brightness || adj.contrast || adj.saturation || adj.hue || (adj.tint && adj.tintAmount > 0)) adjustColours(img.data, adj);
      let hasAlpha = false;
      for (let i = 3; i < img.data.length; i += 4) if (img.data[i]! < 250) { hasAlpha = true; break; }
      ctx.putImageData(img, 0, 0);
      const blob = await canvasBlob(c);
      return { canvas: c, url: blobUrl(blob), hasAlpha };
    })();
    processed.set(key, p);
    if (processed.size > 60) processed.delete(processed.keys().next().value!);
  }
  return p;
}

export { isPlainAdj };

/** Does the canvas have any transparent pixel? (decides PNG vs JPEG when embedding) */
export function canvasHasAlpha(c: HTMLCanvasElement): boolean {
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]! < 250) return true;
  return false;
}
export const canvasToBytes = async (c: HTMLCanvasElement, type: "image/png" | "image/jpeg", q = 0.92) => new Uint8Array(await (await canvasBlob(c, type, q)).arrayBuffer());

/** Natural size of a file the user picked (used for the upload form — never trusted by the server beyond display). */
export async function probeFile(file: File): Promise<{ w: number; h: number }> {
  const bytes = await file.arrayBuffer();
  const mime = sniff(new Uint8Array(bytes, 0, 12));
  if (mime === "image/svg+xml") {
    const s = prepSvg(new TextDecoder().decode(bytes));
    return { w: s.w, h: s.h };
  }
  const url = blobUrl(new Blob([bytes], { type: mime }));
  try {
    const im = await decode(url);
    return { w: im.naturalWidth, h: im.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
