// Builds the real PDF in the browser with pdf-lib: backgrounds from uploaded PDFs stay vector, logos/pictures are embedded,
// text is real selectable text (fonts embedded + subset), shapes are vector. Uses the same text layout as the editor.
import { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, clip, endPath, moveTo, lineTo, appendBezierCurve, closePath, type PDFFont, type PDFImage, type PDFPage, type PDFEmbeddedPage } from "pdf-lib";
import "regenerator-runtime/runtime"; // @pdf-lib/fontkit's Indic shaper (Devanagari) needs it
import fontkit from "@pdf-lib/fontkit";
import { brandValues, fillTokens, isPlainAdj, type Adj, type Brand, type Doc, type El, type PicEl, type Page, type ShapeEl, type TextEl } from "../types";
import { fontDef, fontFile, devaFile, type FontDef } from "./fontDefs";
import { canvasMeasure, ensureFont, layoutText } from "./text";
import { canvasHasAlpha, canvasToBytes, loadAsset, processImage } from "./image";
import { pdfBytes, renderPdfPageCanvas } from "./pdfjs";

const hex = (s: string | null | undefined, d = "#000000") => {
  const h = /^#[0-9a-f]{6}$/i.test(s ?? "") ? (s as string) : d;
  return rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
};
const K = 0.5522847498;

type Face = { font: PDFFont; has: Set<number>; std: boolean };
type PathOp = ["M", number, number] | ["L", number, number] | ["C", number, number, number, number, number, number] | ["Z"];

/** Path of a box in local top-left, y-down coordinates. */
function shapeOps(shape: "rect" | "rounded" | "circle", w: number, h: number, radius: number): PathOp[] {
  if (shape === "circle") {
    const rx = w / 2, ry = h / 2, cx = rx, cy = ry;
    return [["M", cx + rx, cy], ["C", cx + rx, cy + K * ry, cx + K * rx, cy + ry, cx, cy + ry], ["C", cx - K * rx, cy + ry, cx - rx, cy + K * ry, cx - rx, cy], ["C", cx - rx, cy - K * ry, cx - K * rx, cy - ry, cx, cy - ry], ["C", cx + K * rx, cy - ry, cx + rx, cy - K * ry, cx + rx, cy], ["Z"]];
  }
  const r = shape === "rounded" ? Math.min(radius, w / 2, h / 2) : 0;
  if (!r) return [["M", 0, 0], ["L", w, 0], ["L", w, h], ["L", 0, h], ["Z"]];
  const k = r * K;
  return [["M", r, 0], ["L", w - r, 0], ["C", w - r + k, 0, w, r - k, w, r], ["L", w, h - r], ["C", w, h - r + k, w - r + k, h, w - r, h], ["L", r, h], ["C", r - k, h, 0, h - r + k, 0, h - r], ["L", 0, r], ["C", 0, r - k, r - k, 0, r, 0], ["Z"]];
}
const opsToSvg = (ops: PathOp[]) => ops.map((o) => (o[0] === "Z" ? "Z" : o[0] === "M" || o[0] === "L" ? `${o[0]}${o[1]} ${o[2]}` : `C${o[1]} ${o[2]} ${o[3]} ${o[4]} ${o[5]} ${o[6]}`)).join(" ");
function pushClip(page: PDFPage, ops: PathOp[], h: number) {
  const y = (v: number) => h - v;
  const list = ops.map((o) => (o[0] === "M" ? moveTo(o[1], y(o[2])) : o[0] === "L" ? lineTo(o[1], y(o[2])) : o[0] === "C" ? appendBezierCurve(o[1], y(o[2]), o[3], y(o[4]), o[5], y(o[6])) : closePath()));
  page.pushOperators(...list, clip(), endPath());
}

export type ExportOptions = {
  brand: Brand;
  /** one entry per copy; each copy re-runs every page with these {{token}} values (bulk mode). Omit for a single plain export. */
  copies?: Record<string, string>[];
  /** keep {{unknown}} tokens visible (design preview) instead of blanking them (filled copies) */
  keepUnknown?: boolean;
  title?: string;
  onProgress?: (done: number, total: number) => void;
};

export async function exportPdf(doc: Doc, o: ExportOptions): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.registerFontkit(fontkit as never);
  out.setTitle(o.title || "Design");
  out.setCreator("Sky Brand PDF designer");
  out.setProducer("Sky Brand · pdf-lib");

  // ---------- fonts ----------
  const woff = new Map<string, Promise<ArrayBuffer>>();
  const fetchFont = (url: string) => {
    let p = woff.get(url);
    if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error("font"); return r.arrayBuffer(); }); woff.set(url, p); }
    return p;
  };
  const faces = new Map<string, Promise<Face | null>>();
  const embedUrl = (url: string): Promise<Face | null> => {
    let p = faces.get(url);
    if (!p) {
      p = (async () => {
        try {
          const font = await out.embedFont(await fetchFont(url), { subset: true });
          return { font, has: new Set(font.getCharacterSet()), std: false };
        } catch { return null; }
      })();
      faces.set(url, p);
    }
    return p;
  };
  const stdFace = (d: FontDef, bold: boolean, italic: boolean): Promise<Face> => {
    const key = `std:${d.std}:${bold}:${italic}`;
    let p = faces.get(key) as Promise<Face> | undefined;
    if (!p) {
      const S = StandardFonts;
      const name = d.std === "Helvetica" ? (bold ? (italic ? S.HelveticaBoldOblique : S.HelveticaBold) : italic ? S.HelveticaOblique : S.Helvetica)
        : d.std === "TimesRoman" ? (bold ? (italic ? S.TimesRomanBoldItalic : S.TimesRomanBold) : italic ? S.TimesRomanItalic : S.TimesRoman)
        : bold ? (italic ? S.CourierBoldOblique : S.CourierBold) : italic ? S.CourierOblique : S.Courier;
      p = out.embedFont(name).then((font) => ({ font, has: new Set(font.getCharacterSet()), std: true }));
      faces.set(key, p as Promise<Face | null>);
    }
    return p;
  };
  const chains = new Map<string, Face[]>();
  async function chain(key: string, bold: boolean, italic: boolean): Promise<Face[]> {
    const ck = `${key}|${bold}|${italic}`;
    const hit = chains.get(ck);
    if (hit) return hit;
    const d = fontDef(key);
    const w = bold ? 700 : 400;
    const list: (Face | null)[] = [];
    if (d.std) list.push(await stdFace(d, bold, italic && d.italic));
    else list.push(await embedUrl(fontFile(d.stem!, "latin", w, italic && d.italic)));
    const stem = d.stem ?? (d.key === "times" ? "lora" : "inter");
    list.push(await embedUrl(fontFile(stem, "ext", w, false)), await embedUrl(devaFile(w)));
    const res = list.filter((f): f is Face => !!f);
    chains.set(ck, res);
    return res;
  }
  /** Splits text into runs, each drawn with the first face of the chain that has the glyph. */
  const runs = (text: string, fc: Face[]): { text: string; face: Face }[] => {
    const out: { text: string; face: Face }[] = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      let face = fc.find((f) => f.has.has(cp));
      let c = ch;
      if (!face) {
        if (ch === "₹") { face = fc[0]; c = "Rs."; } else { face = fc[0]; c = "?"; }
        if (!face!.has.has(c.codePointAt(0)!)) c = "?";
      } else if (face.std && cp > 255 && !face.has.has(cp)) c = "?";
      const last = out[out.length - 1];
      if (last && last.face === face) last.text += c; else out.push({ text: c, face: face! });
    }
    return out;
  };

  // ---------- pictures ----------
  const imgCache = new Map<string, Promise<{ img: PDFImage; w: number; h: number } | null>>();
  const adjKey = (a: Adj) => JSON.stringify(a);
  function embedPicture(assetId: number, adj: Adj) {
    const key = `${assetId}:${isPlainAdj(adj) ? "plain" : adjKey(adj)}`;
    let p = imgCache.get(key);
    if (!p) {
      p = (async () => {
        try {
          const src = await loadAsset(assetId);
          if (isPlainAdj(adj) && src.mime === "image/png") return { img: await out.embedPng(src.bytes), w: src.w, h: src.h };
          const canvas = isPlainAdj(adj) ? src.canvas : (await processImage(src, adj)).canvas;
          const alpha = isPlainAdj(adj) && src.mime !== "image/svg+xml" && src.mime !== "image/gif" && src.mime !== "image/webp" ? false : canvasHasAlpha(canvas);
          const bytes = await canvasToBytes(canvas, alpha ? "image/png" : "image/jpeg", 0.92);
          return { img: alpha ? await out.embedPng(bytes) : await out.embedJpg(bytes), w: canvas.width, h: canvas.height };
        } catch { return null; }
      })();
      imgCache.set(key, p);
    }
    return p;
  }

  // ---------- background PDFs ----------
  const srcDocs = new Map<number, Promise<PDFDocument | null>>();
  const embeddedPages = new Map<string, Promise<PDFEmbeddedPage | null>>();
  const srcDoc = (asset: number) => {
    let p = srcDocs.get(asset);
    if (!p) { p = pdfBytes(asset).then((b) => PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false })).catch(() => null); srcDocs.set(asset, p); }
    return p;
  };
  const embedBgPage = (asset: number, pageNo: number) => {
    const key = `${asset}:${pageNo}`;
    let p = embeddedPages.get(key);
    if (!p) {
      p = (async () => {
        const sd = await srcDoc(asset);
        if (!sd || pageNo > sd.getPageCount()) return null;
        const sp = sd.getPage(pageNo - 1);
        if (sp.getRotation().angle !== 0) return null; // rotated pages are drawn from a raster instead
        return out.embedPage(sp);
      })().catch(() => null);
      embeddedPages.set(key, p);
    }
    return p;
  };

  // make sure every font the design uses is ready for measuring
  const usedFonts = new Set<string>(["inter"]);
  for (const p of doc.pages) for (const e of p.els) if (e.type === "text") usedFonts.add(e.font);
  await Promise.all([...usedFonts].map(ensureFont));

  const copies = o.copies?.length ? o.copies : [{}];
  const total = copies.length * doc.pages.length;
  let done = 0;

  for (const copy of copies) {
    const vals = { ...brandValues(o.brand), ...Object.fromEntries(Object.entries(copy).map(([k, v]) => [k.toLowerCase(), v])) };
    for (const pg of doc.pages) {
      await drawPage(pg, vals);
      o.onProgress?.(++done, total);
    }
  }

  async function drawPage(pg: Page, vals: Record<string, string>) {
    const page = out.addPage([pg.w, pg.h]);
    page.drawRectangle({ x: 0, y: 0, width: pg.w, height: pg.h, color: hex(pg.bg, "#ffffff") });
    if (pg.pdf) {
      const emb = await embedBgPage(pg.pdf.asset, pg.pdf.page);
      if (emb) page.drawPage(emb, { x: 0, y: 0, width: pg.w, height: pg.h });
      else {
        try {
          const c = await renderPdfPageCanvas(pg.pdf.asset, pg.pdf.page, 1500);
          const jpg = await out.embedJpg(await canvasToBytes(c, "image/jpeg", 0.9));
          page.drawImage(jpg, { x: 0, y: 0, width: pg.w, height: pg.h });
        } catch { /* a background that cannot be read is left blank */ }
      }
    }
    for (const el of pg.els) {
      if (el.hidden) continue;
      await drawEl(page, pg, el, vals);
    }
  }

  async function drawEl(page: PDFPage, pg: Page, el: El, vals: Record<string, string>) {
    const φ = (-el.rot * Math.PI) / 180;
    const cos = Math.cos(φ);
    const sin = Math.sin(φ);
    const cx = el.x + el.w / 2;
    const cyp = pg.h - (el.y + el.h / 2);
    // local space: origin = element's bottom-left corner, y up, rotated about the element's centre
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(cos, sin, -sin, cos, cx - (el.w / 2) * cos + (el.h / 2) * sin, cyp - (el.w / 2) * sin - (el.h / 2) * cos));
    try {
      if (el.type === "text") await drawText(page, el, vals);
      else if (el.type === "image" || el.type === "logo") await drawPicture(page, el, o.brand);
      else drawShape(page, el);
    } finally {
      page.pushOperators(popGraphicsState());
    }
  }

  function drawShape(page: PDFPage, el: ShapeEl) {
    const stroke = el.stroke && el.strokeW > 0 ? hex(el.stroke) : undefined;
    if (el.type === "line") {
      page.drawLine({ start: { x: 0, y: el.h / 2 }, end: { x: el.w, y: el.h / 2 }, thickness: Math.max(0.5, el.strokeW), color: hex(el.stroke, "#05070d"), opacity: el.opacity });
      return;
    }
    const ops = shapeOps(el.type === "ellipse" ? "circle" : el.radius > 0 ? "rounded" : "rect", el.w, el.h, el.radius);
    page.drawSvgPath(opsToSvg(ops), { x: 0, y: el.h, color: el.fill ? hex(el.fill) : undefined, borderColor: stroke, borderWidth: stroke ? el.strokeW : 0, opacity: el.opacity, borderOpacity: el.opacity });
  }

  async function drawPicture(page: PDFPage, el: PicEl, brand: Brand) {
    const id = el.type === "logo" ? brand.logos[el.slot] : el.asset;
    if (!id) return;
    const pic = await embedPicture(id, el.adj);
    if (!pic) return;
    const ia = pic.w / pic.h;
    let dw = el.w, dh = el.h;
    if (el.fit === "contain") { const s = Math.min(el.w / pic.w, el.h / pic.h); dw = pic.w * s; dh = pic.h * s; }
    else if (el.fit === "cover") { const s = Math.max(el.w / pic.w, el.h / pic.h); dw = pic.w * s; dh = pic.h * s; }
    void ia;
    const needClip = el.shape !== "rect" || el.fit === "cover";
    if (needClip) pushClip(page, shapeOps(el.shape, el.w, el.h, el.radius), el.h);
    page.drawImage(pic.img, { x: (el.w - dw) / 2, y: (el.h - dh) / 2, width: dw, height: dh, opacity: el.opacity });
  }

  async function drawText(page: PDFPage, el: TextEl, vals: Record<string, string>) {
    const text = fillTokens(el.text, vals, o.keepUnknown ?? !o.copies);
    if (el.fill) page.drawRectangle({ x: 0, y: 0, width: el.w, height: el.h, color: hex(el.fill), opacity: el.opacity });
    if (!text.trim()) return;
    const laid = layoutText(el, text, canvasMeasure);
    const fc = await chain(el.font, el.bold, el.italic);
    const color = hex(el.color);
    for (const line of laid.lines) {
      if (!line.text) continue;
      const base = el.h - line.y;
      let x = line.x;
      for (const run of runs(line.text, fc)) {
        const draw = (s: string, at: number) => page.drawText(s, { x: at, y: base, size: laid.size, font: run.face.font, color, opacity: el.opacity });
        if (el.letterSpacing) {
          for (const ch of run.text) {
            draw(ch, x);
            x += run.face.font.widthOfTextAtSize(ch, laid.size) + el.letterSpacing;
          }
        } else {
          draw(run.text, x);
          x += run.face.font.widthOfTextAtSize(run.text, laid.size);
        }
      }
      if (el.underline) page.drawLine({ start: { x: line.x, y: base - laid.size * 0.14 }, end: { x: line.x + line.w, y: base - laid.size * 0.14 }, thickness: Math.max(0.5, laid.size / 18), color, opacity: el.opacity });
    }
  }

  return out.save();
}
