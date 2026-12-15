// Draws one page onto a <canvas> (PNG download, list thumbnails). Same layout code as the editor and the PDF.
import { brandValues, fillTokens, type Brand, type ImageEl, type Page, type ShapeEl, type TextEl } from "../types";
import { canvasMeasure, cssFont, ensureFont, layoutText } from "./text";
import { loadAsset, processImage } from "./image";
import { renderPdfPageCanvas } from "./pdfjs";

function pathFor(ctx: CanvasRenderingContext2D, shape: "rect" | "rounded" | "circle", w: number, h: number, r: number) {
  ctx.beginPath();
  if (shape === "circle") ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (shape === "rounded") ctx.roundRect(0, 0, w, h, Math.min(r, w / 2, h / 2));
  else ctx.rect(0, 0, w, h);
}

/** Renders `page` at `scale` canvas px per point. Resolves to a canvas. */
export async function renderPageCanvas(page: Page, brand: Brand, opts: { scale: number; values?: Record<string, string>; keepUnknown?: boolean }): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(page.w * opts.scale));
  c.height = Math.max(1, Math.round(page.h * opts.scale));
  const ctx = c.getContext("2d")!;
  ctx.scale(opts.scale, opts.scale);
  ctx.fillStyle = page.bg;
  ctx.fillRect(0, 0, page.w, page.h);
  const vals = { ...brandValues(brand), ...(opts.values ?? {}) };
  await Promise.all([...new Set(page.els.filter((e): e is TextEl => e.type === "text").map((e) => e.font)), "inter"].map(ensureFont));
  if (page.pdf) {
    try {
      const bg = await renderPdfPageCanvas(page.pdf.asset, page.pdf.page, Math.min(1600, Math.max(300, page.w * opts.scale)));
      ctx.drawImage(bg, 0, 0, page.w, page.h);
    } catch { /* leave the colour */ }
  }
  for (const el of page.els) {
    if (el.hidden) continue;
    ctx.save();
    ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
    ctx.rotate((el.rot * Math.PI) / 180);
    ctx.translate(-el.w / 2, -el.h / 2);
    ctx.globalAlpha = el.opacity;
    if (el.type === "text") drawText(ctx, el, fillTokens(el.text, vals, opts.keepUnknown ?? true));
    else if (el.type === "image" || el.type === "logo") await drawPicture(ctx, el, brand);
    else drawShape(ctx, el);
    ctx.restore();
  }
  return c;
}

function drawShape(ctx: CanvasRenderingContext2D, el: ShapeEl) {
  if (el.type === "line") {
    ctx.strokeStyle = el.stroke ?? "#05070d";
    ctx.lineWidth = Math.max(0.5, el.strokeW);
    ctx.beginPath(); ctx.moveTo(0, el.h / 2); ctx.lineTo(el.w, el.h / 2); ctx.stroke();
    return;
  }
  pathFor(ctx, el.type === "ellipse" ? "circle" : el.radius > 0 ? "rounded" : "rect", el.w, el.h, el.radius);
  if (el.fill) { ctx.fillStyle = el.fill; ctx.fill(); }
  if (el.stroke && el.strokeW > 0) { ctx.strokeStyle = el.stroke; ctx.lineWidth = el.strokeW; ctx.stroke(); }
}

function drawText(ctx: CanvasRenderingContext2D, el: TextEl, text: string) {
  if (el.fill) { ctx.fillStyle = el.fill; ctx.fillRect(0, 0, el.w, el.h); }
  if (!text.trim()) return;
  const laid = layoutText(el, text, canvasMeasure);
  ctx.fillStyle = el.color;
  ctx.textBaseline = "alphabetic";
  ctx.font = cssFont({ font: el.font, bold: el.bold, italic: el.italic, size: laid.size });
  for (const l of laid.lines) {
    if (!l.text) continue;
    if (el.letterSpacing) {
      let x = l.x;
      for (const ch of l.text) { ctx.fillText(ch, x, l.y); x += ctx.measureText(ch).width + el.letterSpacing; }
    } else ctx.fillText(l.text, l.x, l.y);
    if (el.underline) ctx.fillRect(l.x, l.y + laid.size * 0.1, l.w, Math.max(0.5, laid.size / 18));
  }
}

async function drawPicture(ctx: CanvasRenderingContext2D, el: ImageEl, brand: Brand) {
  const id = el.type === "logo" ? brand.logos[el.slot] : el.asset;
  if (!id) return;
  try {
    const src = await loadAsset(id);
    const canvas = (await processImage(src, el.adj)).canvas;
    let dw = el.w, dh = el.h;
    if (el.fit === "contain") { const s = Math.min(el.w / canvas.width, el.h / canvas.height); dw = canvas.width * s; dh = canvas.height * s; }
    else if (el.fit === "cover") { const s = Math.max(el.w / canvas.width, el.h / canvas.height); dw = canvas.width * s; dh = canvas.height * s; }
    ctx.save();
    pathFor(ctx, el.shape, el.w, el.h, el.radius);
    ctx.clip();
    ctx.drawImage(canvas, (el.w - dw) / 2, (el.h - dh) / 2, dw, dh);
    ctx.restore();
  } catch { /* missing picture */ }
}

export const canvasToPngBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
export async function pageThumb(page: Page, brand: Brand, width = 240): Promise<string> {
  const c = await renderPageCanvas(page, brand, { scale: width / page.w });
  return c.toDataURL("image/jpeg", 0.7);
}
