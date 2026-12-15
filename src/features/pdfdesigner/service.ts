import "server-only";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { exec, one, query } from "@/lib/db";
import { saveUpload, uploadRoot, UploadError } from "@/lib/storage";
import { docAssetIds, newDoc, sanitizeDoc, type AssetInfo, type AssetKind, type Doc, type LogoSlot } from "./types";
import type { PdOwner } from "./owner";
import { countAssets, countTemplates, getAsset, getLimits, getStarter, getTemplate } from "./queries";

type O = Pick<PdOwner, "role" | "id" | "tier">;
export class PdError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

// ---------- files ----------
/** Real type from the first bytes — browsers sometimes send an empty or wrong type for SVG/HEIC files. */
export function sniffMime(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).toString() === "GIF8") return "image/gif";
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  const head = b.subarray(0, Math.min(b.length, 2048)).toString("utf8").toLowerCase();
  if (head.includes("<svg")) return "image/svg+xml";
  return null;
}

/** Strips anything active from an SVG (scripts, event handlers, foreignObject, external references). */
export function sanitizeSvg(text: string): string {
  return text
    .replace(/<\?xml[^>]*\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "")
    .replace(/<script[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<script\b[^>]*\/>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, "")
    .replace(/<(iframe|object|embed|audio|video|link|meta)\b[^>]*>/gi, "")
    .replace(/\s(on[a-z]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(xlink:)?href\s*=\s*("\s*(?:javascript|https?|data:text)[^"]*"|'\s*(?:javascript|https?|data:text)[^']*')/gi, "")
    .trim();
}

const MIME_OK: Record<AssetKind, string[]> = {
  logo: ["image/png", "image/jpeg", "image/svg+xml", "image/webp", "image/gif"],
  image: ["image/png", "image/jpeg", "image/svg+xml", "image/webp", "image/gif"],
  pdf: ["application/pdf"],
};

export async function uploadAsset(o: O, file: File | null, kind: AssetKind, opts: { slot?: LogoSlot; width?: number; height?: number } = {}): Promise<AssetInfo> {
  if (!file || typeof file === "string" || file.size === 0) throw new PdError("Choose a file to upload.");
  const limits = await getLimits(o.tier);
  const maxMb = Math.min(10, limits.max_upload_mb);
  if (file.size > maxMb * 1024 * 1024) throw new PdError(`Files can be up to ${maxMb} MB on your plan.`);
  if ((await countAssets(o)) >= limits.max_assets && !(kind === "logo" && opts.slot)) throw new PdError(`Your library is full (${limits.max_assets} files). Delete a few pictures or upgrade your plan.`);
  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime || !MIME_OK[kind].includes(mime)) throw new PdError(kind === "pdf" ? "Upload a PDF file." : "Upload a PNG, JPG, SVG, WebP or GIF picture.");
  let pages: number | null = null;
  if (mime === "image/svg+xml") {
    buf = Buffer.from(sanitizeSvg(buf.toString("utf8")), "utf8");
    if (!buf.toString("utf8", 0, 4096).toLowerCase().includes("<svg")) throw new PdError("That SVG could not be read.");
  }
  if (mime === "application/pdf") {
    try {
      pages = (await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false })).getPageCount();
    } catch {
      throw new PdError("That PDF could not be opened. Try saving it again from the app that made it.");
    }
    if (pages > limits.max_pdf_pages) throw new PdError(`Your plan opens PDFs up to ${limits.max_pdf_pages} pages. This one has ${pages}.`);
  }
  const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" } as Record<string, string>)[mime]!;
  const clean = new File([new Uint8Array(buf)], `upload.${ext}`, { type: mime });
  let stored: string | null;
  try {
    stored = await saveUpload(clean, `pdfdesigner/${o.role}-${o.id}`);
  } catch (e) {
    throw new PdError(e instanceof UploadError ? e.message : "The file could not be saved.");
  }
  if (!stored) throw new PdError("The file could not be saved.");
  const dim = (n: unknown) => (typeof n === "number" && n > 0 && n < 100000 ? Math.round(n) : null);
  const name = (file.name || `${kind}.${ext}`).replace(/[^\w.\- ()]/g, "_").slice(0, 190);
  const { insertId } = await exec(
    "INSERT INTO pd_assets (owner_role, owner_id, kind, name, mime, bytes, width, height, pages, stored_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [o.role, o.id, kind, name, mime, buf.length, dim(opts.width), dim(opts.height), pages, stored],
  );
  if (kind === "logo" && opts.slot) await assignBrandLogo(o, opts.slot, insertId);
  return { id: insertId, kind, name, mime, bytes: buf.length, width: dim(opts.width), height: dim(opts.height), pages };
}

export async function readAssetFile(o: Pick<PdOwner, "role" | "id">, id: number): Promise<{ buf: Buffer; mime: string; name: string } | null> {
  const a = await getAsset(o, id);
  if (!a) return null;
  const root = uploadRoot();
  const full = path.resolve(root, a.stored_path.replace(/^\/uploads\//, ""));
  if (!full.startsWith(root + path.sep)) return null;
  try {
    return { buf: await readFile(full), mime: a.mime, name: a.name };
  } catch {
    return null;
  }
}

async function dropFile(stored: string) {
  const root = uploadRoot();
  const full = path.resolve(root, stored.replace(/^\/uploads\//, ""));
  if (!full.startsWith(root + path.sep)) return;
  try { await unlink(full); } catch { /* already gone */ }
}

const SLOT_COL: Record<LogoSlot, string> = { logo: "logo_id", logo_white: "logo_white_id", icon: "icon_id", partner: "partner_id" };

async function ensureBrandRow(o: Pick<PdOwner, "role" | "id">) {
  await exec("INSERT IGNORE INTO pd_brand (owner_role, owner_id) VALUES (?, ?)", [o.role, o.id]);
}

/** Puts an uploaded picture into a brand-kit slot (null = empty the slot). The old file in that slot is deleted. */
export async function assignBrandLogo(o: Pick<PdOwner, "role" | "id">, slot: LogoSlot, assetId: number | null) {
  const col = SLOT_COL[slot];
  if (!col) throw new PdError("Unknown logo slot.");
  if (assetId !== null && !(await getAsset(o, assetId))) throw new PdError("That picture was not found.", 404);
  await ensureBrandRow(o);
  const prev = await one<{ id: number | null }>(`SELECT ${col} AS id FROM pd_brand WHERE owner_role = ? AND owner_id = ?`, [o.role, o.id]);
  await exec(`UPDATE pd_brand SET ${col} = ? WHERE owner_role = ? AND owner_id = ?`, [assetId, o.role, o.id]);
  if (prev?.id && prev.id !== assetId) await removeAsset(o, prev.id);
}

export async function removeAsset(o: Pick<PdOwner, "role" | "id">, id: number) {
  const a = await getAsset(o, id);
  if (!a) throw new PdError("That file was not found.", 404);
  const brand = await one<Record<string, number | null>>("SELECT logo_id, logo_white_id, icon_id, partner_id FROM pd_brand WHERE owner_role = ? AND owner_id = ?", [o.role, o.id]);
  if (brand) for (const col of Object.values(SLOT_COL)) if (brand[col] === id) await exec(`UPDATE pd_brand SET ${col} = NULL WHERE owner_role = ? AND owner_id = ?`, [o.role, o.id]);
  await exec("UPDATE pd_assets SET deleted_at = NOW() WHERE id = ?", [id]);
  await dropFile(a.stored_path);
}

/** A background PDF no design uses any more is removed to save the owner's space. */
async function purgeOrphanPdfs(o: Pick<PdOwner, "role" | "id">) {
  const pdfs = await query<{ id: number }>("SELECT id FROM pd_assets WHERE owner_role = ? AND owner_id = ? AND kind = 'pdf' AND deleted_at IS NULL", [o.role, o.id]);
  for (const p of pdfs) {
    const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM pd_templates WHERE owner_role = ? AND owner_id = ? AND deleted_at IS NULL AND doc LIKE ?", [o.role, o.id, `%"asset":${p.id},%`]);
    if (!used?.n) await removeAsset(o, p.id);
  }
}

// ---------- templates ----------
async function mustFitPlan(o: O) {
  const limits = await getLimits(o.tier);
  if ((await countTemplates(o)) >= limits.max_templates) throw new PdError(`Your plan keeps up to ${limits.max_templates} designs. Delete one or upgrade your plan to add more.`);
  return limits;
}

/** Drops references to pictures/PDFs that do not belong to this owner. */
async function ownedOnly(o: O, doc: Doc): Promise<Doc> {
  const { images, pdfs } = docAssetIds(doc);
  const ok = new Set<number>();
  for (const id of [...images, ...pdfs]) if (await getAsset(o, id)) ok.add(id);
  return {
    ...doc,
    pages: doc.pages.map((p) => ({
      ...p,
      pdf: p.pdf && ok.has(p.pdf.asset) ? p.pdf : null,
      els: p.els.map((e) => (e.type === "image" && e.asset && !ok.has(e.asset) ? { ...e, asset: null } : e)),
    })),
  };
}

export type CreateInput =
  | { mode: "blank"; w?: number; h?: number; kind?: "document" | "presentation"; title?: string }
  | { mode: "starter"; starterId: number }
  | { mode: "pdf"; assetId: number; sizes?: { w: number; h: number }[]; title?: string };

export async function createTemplate(o: O, input: CreateInput): Promise<number> {
  const limits = await mustFitPlan(o);
  let doc: Doc;
  let title = "Untitled design";
  let starterId: number | null = null;
  if (input.mode === "starter") {
    const s = await getStarter(input.starterId);
    if (!s || !s.active) throw new PdError("That starter template is not available.", 404);
    const parsed = sanitizeDoc(safeJson(s.doc), limits.max_pages);
    if (!parsed) throw new PdError("That starter template is empty.");
    doc = parsed;
    title = s.title;
    starterId = s.id;
  } else if (input.mode === "pdf") {
    const a = await getAsset(o, input.assetId);
    if (!a || a.kind !== "pdf" || !a.pages) throw new PdError("Upload the PDF first.", 404);
    if (a.pages > limits.max_pages) throw new PdError(`Designs can have up to ${limits.max_pages} pages on your plan; this PDF has ${a.pages}.`);
    const raw = {
      v: 1, kind: "document",
      pages: Array.from({ length: a.pages }, (_, i) => ({ id: `pg${i}x${Date.now().toString(36)}`, w: input.sizes?.[i]?.w ?? 595, h: input.sizes?.[i]?.h ?? 842, bg: "#ffffff", pdf: { asset: a.id, page: i + 1 }, els: [] })),
    };
    doc = sanitizeDoc(raw, limits.max_pages)!;
    title = (input.title || a.name.replace(/\.pdf$/i, "")).slice(0, 160) || "Imported PDF";
  } else {
    const w = Math.min(4000, Math.max(100, Math.round(input.w ?? 595)));
    const h = Math.min(4000, Math.max(100, Math.round(input.h ?? 842)));
    doc = newDoc(w, h, input.kind === "presentation" ? "presentation" : "document");
    title = (input.title || (input.kind === "presentation" ? "Untitled presentation" : "Untitled design")).slice(0, 160);
  }
  const { insertId } = await exec("INSERT INTO pd_templates (owner_role, owner_id, title, kind, page_count, doc, starter_id) VALUES (?, ?, ?, ?, ?, ?, ?)", [o.role, o.id, title, doc.kind, doc.pages.length, JSON.stringify(doc), starterId]);
  return insertId;
}

const safeJson = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };

export async function saveTemplate(o: O, id: number, input: { title?: string; doc?: unknown; thumb?: string | null }) {
  const t = await getTemplate(o, id);
  if (!t) throw new PdError("That design was not found.", 404);
  const limits = await getLimits(o.tier);
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (typeof input.title === "string") { sets.push("title = ?"); vals.push(input.title.trim().slice(0, 160) || "Untitled design"); }
  if (input.doc !== undefined) {
    const parsed = sanitizeDoc(input.doc, limits.max_pages);
    if (!parsed) throw new PdError("That design could not be saved (it has no pages).");
    if (Array.isArray((input.doc as { pages?: unknown[] }).pages) && (input.doc as { pages: unknown[] }).pages.length > limits.max_pages) throw new PdError(`Your plan allows ${limits.max_pages} pages per design.`);
    const clean = await ownedOnly(o, parsed);
    const json = JSON.stringify(clean);
    if (json.length > 3_000_000) throw new PdError("This design is too large to save. Remove a few elements.");
    sets.push("doc = ?", "kind = ?", "page_count = ?");
    vals.push(json, clean.kind, clean.pages.length);
  }
  if (typeof input.thumb === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{20,90000}$/.test(input.thumb)) { sets.push("thumb = ?"); vals.push(input.thumb); }
  if (!sets.length) return;
  await exec(`UPDATE pd_templates SET ${sets.join(", ")} WHERE id = ? AND owner_role = ? AND owner_id = ?`, [...vals, id, o.role, o.id]);
}

export async function renameTemplate(o: O, id: number, title: string) {
  await saveTemplate(o, id, { title });
}

export async function duplicateTemplate(o: O, id: number): Promise<number> {
  await mustFitPlan(o);
  const t = await getTemplate(o, id);
  if (!t) throw new PdError("That design was not found.", 404);
  const { insertId } = await exec("INSERT INTO pd_templates (owner_role, owner_id, title, kind, page_count, doc, thumb) VALUES (?, ?, ?, ?, ?, ?, ?)", [o.role, o.id, `${t.title} (copy)`.slice(0, 160), t.kind, t.page_count, t.doc, t.thumb]);
  return insertId;
}

export async function deleteTemplate(o: O, id: number) {
  const r = await exec("UPDATE pd_templates SET deleted_at = NOW() WHERE id = ? AND owner_role = ? AND owner_id = ? AND deleted_at IS NULL", [id, o.role, o.id]);
  if (!r.affectedRows) throw new PdError("That design was not found.", 404);
  await purgeOrphanPdfs(o);
}

// ---------- brand text ----------
export type BrandText = { company: string; tagline: string; address: string; phone: string; email: string; website: string; gst: string; color: string; color2: string };
export async function saveBrandText(o: Pick<PdOwner, "role" | "id">, t: BrandText) {
  await ensureBrandRow(o);
  const hex = (v: string, d: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
  await exec(
    "UPDATE pd_brand SET company = ?, tagline = ?, address = ?, phone = ?, email = ?, website = ?, gst = ?, color = ?, color2 = ? WHERE owner_role = ? AND owner_id = ?",
    [t.company.slice(0, 160), t.tagline.slice(0, 200), t.address.slice(0, 500), t.phone.slice(0, 60), t.email.slice(0, 160), t.website.slice(0, 200), t.gst.slice(0, 40), hex(t.color, "#1463ff"), hex(t.color2, "#05070d"), o.role, o.id],
  );
}
