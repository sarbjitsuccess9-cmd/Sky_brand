import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { exec, one } from "@/lib/db";
import { getSession, type Session } from "@/lib/session";
import { slugify } from "@/lib/format";
import { uploadRoot, UploadError } from "@/lib/storage";
import { CREATOR_ROLES, RESERVED_SLUGS, type BrandRole } from "./config";
import { myCreator, type MyCreator } from "./queries";

// Identity, ledger and upload helpers shared by the server actions, the payment handler and the pages.

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** The signed-in creator profile (any account type except staff), or null. Never reads ids from the browser. */
export async function sessionCreator(): Promise<{ session: Session; creator: MyCreator | null } | null> {
  const s = await getSession();
  if (!s || !CREATOR_ROLES.includes(s.role as never)) return null;
  return { session: s, creator: await myCreator(s.role, s.uid) };
}
export async function approvedCreator(): Promise<{ session: Session; creator: MyCreator } | null> {
  const c = await sessionCreator();
  return c?.creator && c.creator.status === "approved" ? { session: c.session, creator: c.creator } : null;
}

export type Brand = { role: BrandRole; id: number; name: string; business: string; phone: string | null; surface: "engine" | "seller"; basePath: "/engine/influencers" | "/seller/influencers" };
export async function loadBrand(role: BrandRole, id: number): Promise<Brand | null> {
  if (role === "entrepreneur") {
    const r = await one<{ name: string; business_name: string | null; mobile: string | null }>("SELECT name, business_name, mobile FROM eb_vendor_list WHERE id = ?", [id]);
    return r && { role, id, name: r.name, business: r.business_name || r.name, phone: r.mobile, surface: "engine", basePath: "/engine/influencers" };
  }
  if (role === "vendor") {
    const r = await one<{ name: string; shop: string | null; contact: string | null }>("SELECT COALESCE(NULLIF(shop_owner, ''), shop_name) AS name, shop_name AS shop, contact FROM vendor_list WHERE id = ? AND delete_flag = 0", [id]);
    return r && { role, id, name: r.name, business: r.shop || r.name, phone: r.contact, surface: "seller", basePath: "/seller/influencers" };
  }
  const r = await one<{ name: string; company_name: string | null; mobile: string | null }>("SELECT name, company_name, mobile FROM b_vendor_list WHERE id = ?", [id]);
  return r && { role, id, name: r.name, business: r.company_name || r.name, phone: r.mobile, surface: "seller", basePath: "/seller/influencers" };
}
/** For server actions: the signed-in brand (entrepreneur or seller), or null. */
export async function sessionBrand(): Promise<Brand | null> {
  const s = await getSession();
  if (!s || !["entrepreneur", "vendor", "retailer"].includes(s.role)) return null;
  return loadBrand(s.role as BrandRole, s.uid);
}

export async function logEvent(engagementId: number, actor: "brand" | "creator" | "staff" | "system", kind: string, note?: string | null) {
  await exec("INSERT INTO sky_influencer_events (engagement_id, actor, kind, note) VALUES (?, ?, ?, ?)", [engagementId, actor, kind, note ? note.slice(0, 600) : null]);
}

export async function uniqueSlug(name: string): Promise<string> {
  let base = slugify(name) || "creator";
  if (RESERVED_SLUGS.has(base)) base = `${base}-creator`;
  let slug = base;
  for (let i = 0; i < 8; i++) {
    if (!(await one("SELECT id FROM sky_influencers WHERE slug = ?", [slug]))) return slug;
    slug = `${base}-${randomBytes(2).toString("hex")}`;
  }
  return `${base}-${randomBytes(4).toString("hex")}`;
}

/* ── Ledger ───────────────────────────────────────────────────────────────────────────────── */
export const feeOf = (gross: number, pct: number) => round2((gross * pct) / 100);

/** Brand-approved work becomes payable once the money is held (funded) — or at once when no up-front fee was agreed. */
export async function promoteEarning(engagementId: number) {
  const e = await one<{ status: string; funded: number; agreed_amount: number | null }>("SELECT status, funded, agreed_amount FROM sky_influencer_engagements WHERE id = ?", [engagementId]);
  if (!e || !["approved", "completed"].includes(e.status)) return;
  if (Number(e.agreed_amount ?? 0) > 0 && !e.funded) return;
  await exec("UPDATE sky_influencer_ledger SET status = 'approved' WHERE engagement_id = ? AND kind = 'fixed' AND status = 'pending'", [engagementId]);
}

/* ── Uploads ──────────────────────────────────────────────────────────────────────────────── */
// Deliverable media: video as well as images/PDF. Kept inside the server-action body limit (12 MB).
const MEDIA: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
export const MAX_MEDIA_BYTES = 11 * 1024 * 1024;
export async function saveCreatorMedia(file: File | null | undefined, folder: string): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  const ext = MEDIA[file.type];
  if (!ext) throw new UploadError("Upload an MP4, MOV or WebM video (or a JPG, PNG, WebP or PDF).");
  if (file.size > MAX_MEDIA_BYTES) throw new UploadError("Files must be 11 MB or smaller — for bigger videos paste a Drive, YouTube or Instagram link instead.");
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  const dir = path.join(uploadRoot(), folder, month);
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(10).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${folder}/${month}/${name}`;
}
export { UploadError };
