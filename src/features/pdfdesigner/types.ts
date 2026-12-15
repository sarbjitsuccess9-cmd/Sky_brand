// PDF designer — the document model shared by the editor (browser), the exporter and the server.
// Client-safe: no "server-only", no DOM. A design is saved as ONE JSON blob per template (internal only — never shown or uploaded by users).
// Logos are NOT stored by id inside a design: a logo box only says which brand-kit slot it shows ("logo", "logo_white"…), and text
// holds {{tokens}} — so changing the brand kit once updates every page of every design.

export type LogoSlot = "logo" | "logo_white" | "icon" | "partner";
export const LOGO_SLOTS: { key: LogoSlot; label: string; hint: string }[] = [
  { key: "logo", label: "Primary logo", hint: "Your main logo — shown on light pages." },
  { key: "logo_white", label: "White logo", hint: "A white or light version for dark backgrounds." },
  { key: "icon", label: "Icon / mark", hint: "A small square mark (favicon, monogram)." },
  { key: "partner", label: "Partner logo", hint: "A partner, certification or 'as seen on' logo." },
];

/** Brand-kit text tokens (typed in as {{company}} etc.). */
export const BRAND_TOKENS = ["company", "tagline", "address", "phone", "email", "website", "gst"] as const;
export type BrandToken = (typeof BRAND_TOKENS)[number];
export const BRAND_TOKEN_LABEL: Record<BrandToken, string> = {
  company: "Company name",
  tagline: "Tagline",
  address: "Address",
  phone: "Phone",
  email: "Email",
  website: "Website",
  gst: "GST number",
};
/** Tokens that fill themselves (never asked for in "Make a copy for…"). */
export const AUTO_TOKENS = ["date", "year"] as const;

export type Brand = {
  company: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  gst: string;
  color: string;
  color2: string;
  /** brand slot → pd_assets.id */
  logos: Partial<Record<LogoSlot, number>>;
};
export const EMPTY_BRAND: Brand = { company: "", tagline: "", address: "", phone: "", email: "", website: "", gst: "", color: "#1463ff", color2: "#05070d", logos: {} };

export type Adj = {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  hue: number; // -180..180
  tint: string | null; // colour that the picture is painted in (e.g. white to force a white logo)
  tintAmount: number; // 0..100
  removeBg: boolean; // knock out the colour found at the picture's edge
  bgTol: number; // 0..100 tolerance
};
export const DEFAULT_ADJ: Adj = { brightness: 0, contrast: 0, saturation: 0, hue: 0, tint: null, tintAmount: 100, removeBg: false, bgTol: 30 };
export const isPlainAdj = (a: Adj) => !a.brightness && !a.contrast && !a.saturation && !a.hue && !(a.tint && a.tintAmount > 0) && !a.removeBg;

type Base = { id: string; x: number; y: number; w: number; h: number; rot: number; opacity: number; locked?: boolean; hidden?: boolean; name?: string };
export type TextAlign = "left" | "center" | "right";
export type TextEl = Base & {
  type: "text";
  text: string;
  font: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: TextAlign;
  lineHeight: number;
  letterSpacing: number;
  textTransform: "none" | "upper" | "lower" | "title";
  fit: "wrap" | "shrink" | "single";
  vAlign: "top" | "middle" | "bottom";
  fill: string | null;
  pad: number;
};
type PicBase = Base & {
  asset: number | null; // type "image": the picture; "logo" ignores it and uses `slot`
  slot: LogoSlot;
  fit: "contain" | "cover" | "stretch";
  shape: "rect" | "rounded" | "circle";
  radius: number;
  adj: Adj;
};
export type ImageEl = PicBase & { type: "image" };
export type LogoEl = PicBase & { type: "logo" };
export type PicEl = ImageEl | LogoEl;
export type ShapeEl = Base & { type: "rect" | "ellipse" | "line"; fill: string | null; stroke: string | null; strokeW: number; radius: number };
export type El = TextEl | ImageEl | LogoEl | ShapeEl;
export type ElType = El["type"];

export type Page = {
  id: string;
  w: number;
  h: number;
  bg: string;
  /** an uploaded PDF page used as this page's background */
  pdf?: { asset: number; page: number } | null;
  els: El[];
};
export type Doc = { v: 1; kind: "document" | "presentation"; pages: Page[] };

export const MAX_ELS_PER_PAGE = 300;
export const MAX_PAGES_HARD = 300;

export const PAGE_PRESETS: { key: string; label: string; w: number; h: number; kind?: "presentation" }[] = [
  { key: "a4", label: "A4 portrait", w: 595, h: 842 },
  { key: "a4l", label: "A4 landscape", w: 842, h: 595 },
  { key: "a5", label: "A5 portrait", w: 420, h: 595 },
  { key: "letter", label: "US Letter", w: 612, h: 792 },
  { key: "square", label: "Square post", w: 600, h: 600 },
  { key: "story", label: "Story / reel 9:16", w: 540, h: 960 },
  { key: "slide", label: "Presentation 16:9", w: 960, h: 540, kind: "presentation" },
];

export const uid = (p = "e") => `${p}${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

export function newPage(w = 595, h = 842, bg = "#ffffff"): Page {
  return { id: uid("p"), w, h, bg, pdf: null, els: [] };
}
export const newDoc = (w = 595, h = 842, kind: Doc["kind"] = "document"): Doc => ({ v: 1, kind, pages: [newPage(w, h)] });

const base = (type: ElType, x: number, y: number, w: number, h: number): Base => ({ id: uid(), x, y, w, h, rot: 0, opacity: 1 });

export function newText(x: number, y: number, w = 260, h = 60, text = "Double-click to edit"): TextEl {
  return {
    ...base("text", x, y, w, h), type: "text", text, font: "inter", size: 24, color: "#05070d", bold: false, italic: false, underline: false,
    align: "left", lineHeight: 1.25, letterSpacing: 0, textTransform: "none", fit: "wrap", vAlign: "top", fill: null, pad: 0,
  };
}
export function newImage(type: "image" | "logo", x: number, y: number, w = 200, h = 140): PicEl {
  return { ...base(type, x, y, w, h), type, asset: null, slot: "logo", fit: "contain", shape: "rect", radius: 16, adj: { ...DEFAULT_ADJ } } as PicEl;
}
export function newShape(type: "rect" | "ellipse" | "line", x: number, y: number, w = 200, h = 120): ShapeEl {
  return {
    ...base(type, x, y, w, type === "line" ? 4 : h), type, fill: type === "line" ? null : "#1463ff", stroke: type === "line" ? "#05070d" : null,
    strokeW: type === "line" ? 3 : 0, radius: 0,
  };
}

// ---------- tokens ----------
const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_]{1,40})\s*\}\}/g;
export function textTokens(text: string): string[] {
  return [...text.matchAll(TOKEN_RE)].map((m) => m[1]!.toLowerCase());
}
/** Every {{token}} used by the design, in first-seen order. */
export function docTokens(doc: Doc): string[] {
  const seen = new Set<string>();
  for (const p of doc.pages) for (const e of p.els) if (e.type === "text") for (const t of textTokens(e.text)) seen.add(t);
  return [...seen];
}
export function fillTokens(text: string, values: Record<string, string>, keepUnknown = true): string {
  return text.replace(TOKEN_RE, (m, k: string) => {
    const v = values[k.toLowerCase()];
    return v !== undefined ? v : keepUnknown ? m : "";
  });
}
export function brandValues(b: Brand): Record<string, string> {
  const now = new Date();
  return {
    company: b.company, tagline: b.tagline, address: b.address, phone: b.phone, email: b.email, website: b.website, gst: b.gst,
    date: now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
    year: String(now.getFullYear()),
  };
}
export const isFillable = (token: string) => !(BRAND_TOKENS as readonly string[]).includes(token) && !(AUTO_TOKENS as readonly string[]).includes(token);

export function applyTransform(s: string, t: TextEl["textTransform"]): string {
  if (t === "upper") return s.toUpperCase();
  if (t === "lower") return s.toLowerCase();
  if (t === "title") return s.toLowerCase().replace(/(^|\s)(\S)/g, (_, a: string, b: string) => a + b.toUpperCase());
  return s;
}

// ---------- validation (used by the server on every save and by the editor on load) ----------
const num = (v: unknown, d: number, lo: number, hi: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};
const str = (v: unknown, d: string, max = 4000) => (typeof v === "string" ? v.slice(0, max) : d);
const color = (v: unknown, d: string | null): string | null => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : v === null ? null : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const int = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

function cleanAdj(a: unknown): Adj {
  const o = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
  return {
    brightness: num(o.brightness, 0, -100, 100), contrast: num(o.contrast, 0, -100, 100), saturation: num(o.saturation, 0, -100, 100), hue: num(o.hue, 0, -180, 180),
    tint: color(o.tint, null), tintAmount: num(o.tintAmount, 100, 0, 100), removeBg: o.removeBg === true, bgTol: num(o.bgTol, 30, 0, 100),
  };
}

function cleanEl(raw: unknown): El | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const b = {
    id: str(o.id, uid(), 24).replace(/[^\w-]/g, "") || uid(), x: num(o.x, 0, -5000, 9000), y: num(o.y, 0, -5000, 9000), w: num(o.w, 100, 1, 9000), h: num(o.h, 60, 1, 9000),
    rot: num(o.rot, 0, -360, 360), opacity: num(o.opacity, 1, 0, 1), locked: o.locked === true ? true : undefined, hidden: o.hidden === true ? true : undefined,
    name: typeof o.name === "string" ? o.name.slice(0, 60) : undefined,
  };
  const t = o.type;
  if (t === "text") {
    return {
      ...b, type: "text", text: str(o.text, ""), font: str(o.font, "inter", 40).replace(/[^\w-]/g, "") || "inter", size: num(o.size, 24, 2, 600), color: color(o.color, "#05070d") ?? "#05070d",
      bold: o.bold === true, italic: o.italic === true, underline: o.underline === true, align: oneOf(o.align, ["left", "center", "right"] as const, "left"),
      lineHeight: num(o.lineHeight, 1.25, 0.6, 4), letterSpacing: num(o.letterSpacing, 0, -10, 60), textTransform: oneOf(o.textTransform, ["none", "upper", "lower", "title"] as const, "none"),
      fit: oneOf(o.fit, ["wrap", "shrink", "single"] as const, "wrap"), vAlign: oneOf(o.vAlign, ["top", "middle", "bottom"] as const, "top"), fill: color(o.fill, null), pad: num(o.pad, 0, 0, 200),
    };
  }
  if (t === "image" || t === "logo") {
    return {
      ...b, type: t, asset: int(o.asset), slot: oneOf(o.slot, ["logo", "logo_white", "icon", "partner"] as const, "logo"), fit: oneOf(o.fit, ["contain", "cover", "stretch"] as const, "contain"),
      shape: oneOf(o.shape, ["rect", "rounded", "circle"] as const, "rect"), radius: num(o.radius, 16, 0, 1000), adj: cleanAdj(o.adj),
    };
  }
  if (t === "rect" || t === "ellipse" || t === "line") {
    return { ...b, type: t, fill: color(o.fill, null), stroke: color(o.stroke, null), strokeW: num(o.strokeW, 0, 0, 200), radius: num(o.radius, 0, 0, 2000) };
  }
  return null;
}

/** Turns anything into a safe Doc (drops unknown fields, clamps numbers, caps sizes). Returns null when there is nothing usable. */
export function sanitizeDoc(raw: unknown, maxPages = MAX_PAGES_HARD): Doc | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const pagesIn = Array.isArray(o.pages) ? o.pages.slice(0, Math.min(maxPages, MAX_PAGES_HARD)) : [];
  const pages: Page[] = [];
  for (const p of pagesIn) {
    if (!p || typeof p !== "object") continue;
    const q = p as Record<string, unknown>;
    const pdfIn = q.pdf && typeof q.pdf === "object" ? (q.pdf as Record<string, unknown>) : null;
    const pdfAsset = pdfIn ? int(pdfIn.asset) : null;
    const pdfPage = pdfIn ? int(pdfIn.page) : null;
    pages.push({
      id: str(q.id, uid("p"), 24).replace(/[^\w-]/g, "") || uid("p"),
      w: num(q.w, 595, 50, 4000),
      h: num(q.h, 842, 50, 4000),
      bg: color(q.bg, "#ffffff") ?? "#ffffff",
      pdf: pdfAsset && pdfPage ? { asset: pdfAsset, page: pdfPage } : null,
      els: (Array.isArray(q.els) ? q.els.slice(0, MAX_ELS_PER_PAGE) : []).map(cleanEl).filter((e): e is El => !!e),
    });
  }
  if (!pages.length) return null;
  return { v: 1, kind: o.kind === "presentation" ? "presentation" : "document", pages };
}

export function docAssetIds(doc: Doc): { images: number[]; pdfs: number[] } {
  const images = new Set<number>();
  const pdfs = new Set<number>();
  for (const p of doc.pages) {
    if (p.pdf) pdfs.add(p.pdf.asset);
    for (const e of p.els) if (e.type === "image" && e.asset) images.add(e.asset);
  }
  return { images: [...images], pdfs: [...pdfs] };
}

// ---------- plan tiers & limits ----------
export type Limits = { tier: string; label: string; max_templates: number; max_pages: number; max_assets: number; max_upload_mb: number; max_pdf_pages: number; max_bulk_rows: number };
export type AssetKind = "logo" | "image" | "pdf";
export type AssetInfo = { id: number; kind: AssetKind; name: string; mime: string; bytes: number; width: number | null; height: number | null; pages: number | null };
export const assetFileUrl = (id: number) => `/api/pdfdesigner/assets/${id}/file`;
