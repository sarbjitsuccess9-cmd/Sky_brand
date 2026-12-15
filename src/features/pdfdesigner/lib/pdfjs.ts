// pdf.js wrapper (browser only). The library and worker are served from /pdfjs (copied into /public) so nothing leaves the site.
import { assetFileUrl } from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type PdfjsLib = any;
declare global {
  interface Window { __pdfjsLib?: PdfjsLib }
}

let loading: Promise<PdfjsLib> | null = null;
export function pdfjs(): Promise<PdfjsLib> {
  if (typeof window === "undefined") return Promise.reject(new Error("browser only"));
  if (window.__pdfjsLib) return Promise.resolve(window.__pdfjsLib);
  loading ??= new Promise((res, rej) => {
    const done = () => (window.__pdfjsLib ? res(window.__pdfjsLib) : rej(new Error("PDF engine missing")));
    window.addEventListener("pdfjs-loaded", done, { once: true });
    const s = document.createElement("script");
    s.type = "module";
    s.src = "/pdfjs/loader.mjs";
    s.onerror = () => { loading = null; rej(new Error("Could not load the PDF engine.")); };
    document.head.appendChild(s);
  });
  return loading;
}

const docOpts = { cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdfjs/standard_fonts/", isEvalSupported: false };

export async function openPdfBytes(bytes: ArrayBuffer | Uint8Array): Promise<any> {
  const lib = await pdfjs();
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  return lib.getDocument({ data, ...docOpts }).promise;
}

const docs = new Map<number, Promise<any>>();
const srcBytes = new Map<number, Promise<ArrayBuffer>>();
export function pdfBytes(asset: number): Promise<ArrayBuffer> {
  let p = srcBytes.get(asset);
  if (!p) {
    p = fetch(assetFileUrl(asset), { credentials: "same-origin" }).then((r) => {
      if (!r.ok) throw new Error("Background PDF not found");
      return r.arrayBuffer();
    });
    p.catch(() => srcBytes.delete(asset));
    srcBytes.set(asset, p);
  }
  return p;
}
export function pdfDoc(asset: number): Promise<any> {
  let p = docs.get(asset);
  if (!p) {
    p = pdfBytes(asset).then(openPdfBytes);
    p.catch(() => docs.delete(asset));
    docs.set(asset, p);
  }
  return p;
}

/** Page sizes (points, rotation applied) of a PDF the user just picked. */
export async function inspectPdfFile(file: File): Promise<{ pages: { w: number; h: number }[] }> {
  const doc = await openPdfBytes(await file.arrayBuffer());
  const pages: { w: number; h: number }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
    pages.push({ w: Math.round(vp.width), h: Math.round(vp.height) });
  }
  doc.destroy?.();
  return { pages };
}

const renders = new Map<string, Promise<string>>();
let chain: Promise<unknown> = Promise.resolve();
/** Renders one page of an uploaded PDF to a JPEG object URL about `width` px wide (cached; renders are queued one at a time). */
export function renderPdfPage(asset: number, pageNo: number, width: number): Promise<string> {
  const bucket = width <= 220 ? 200 : width <= 700 ? 640 : 1400;
  const key = `${asset}:${pageNo}:${bucket}`;
  let p = renders.get(key);
  if (!p) {
    p = new Promise<string>((res, rej) => {
      chain = chain.then(async () => {
        try {
          const doc = await pdfDoc(asset);
          const page = await doc.getPage(pageNo);
          const vp1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: bucket / vp1.width });
          const c = document.createElement("canvas");
          c.width = Math.ceil(vp.width);
          c.height = Math.ceil(vp.height);
          const ctx = c.getContext("2d")!;
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const blob = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("encode"))), "image/jpeg", 0.85));
          res(URL.createObjectURL(blob));
        } catch (e) {
          renders.delete(key);
          rej(e);
        }
      });
    });
    renders.set(key, p);
  }
  return p;
}

/** The raster of a PDF page as a canvas — used by the exporter when a page cannot be embedded as vector. */
export async function renderPdfPageCanvas(asset: number, pageNo: number, width: number): Promise<HTMLCanvasElement> {
  const doc = await pdfDoc(asset);
  const page = await doc.getPage(pageNo);
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / vp1.width });
  const c = document.createElement("canvas");
  c.width = Math.ceil(vp.width);
  c.height = Math.ceil(vp.height);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}
