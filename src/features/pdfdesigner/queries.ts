import "server-only";
import { exec, one, query } from "@/lib/db";
import { EMPTY_BRAND, type AssetInfo, type Brand, type Limits } from "./types";
import type { PdOwner } from "./owner";

type O = Pick<PdOwner, "role" | "id">;

export type TemplateRow = { id: number; title: string; kind: "document" | "presentation"; page_count: number; thumb: string | null; updated_at: string; created_at: string };
export type StarterRow = { id: number; slug: string; title: string; category: string; description: string | null; kind: "document" | "presentation"; sort_order: number; active: number; doc: string };
export type FontRow = { font_key: string; label: string; sort_order: number; active: number };

export async function getLimits(tier: string): Promise<Limits> {
  const r = await one<Limits>("SELECT * FROM pd_limits WHERE tier = ?", [tier]);
  return r ?? (await one<Limits>("SELECT * FROM pd_limits WHERE tier = 'spark'")) ?? { tier, label: tier, max_templates: 5, max_pages: 10, max_assets: 20, max_upload_mb: 10, max_pdf_pages: 20, max_bulk_rows: 25 };
}
export const listLimits = () => query<Limits & { sort_order: number }>("SELECT * FROM pd_limits ORDER BY sort_order, tier");

export async function getBrand(o: O): Promise<Brand> {
  const r = await one<Record<string, string | number | null>>("SELECT * FROM pd_brand WHERE owner_role = ? AND owner_id = ?", [o.role, o.id]);
  if (!r) return { ...EMPTY_BRAND, logos: {} };
  const logos: Brand["logos"] = {};
  if (r.logo_id) logos.logo = Number(r.logo_id);
  if (r.logo_white_id) logos.logo_white = Number(r.logo_white_id);
  if (r.icon_id) logos.icon = Number(r.icon_id);
  if (r.partner_id) logos.partner = Number(r.partner_id);
  return {
    company: String(r.company ?? ""), tagline: String(r.tagline ?? ""), address: String(r.address ?? ""), phone: String(r.phone ?? ""), email: String(r.email ?? ""),
    website: String(r.website ?? ""), gst: String(r.gst ?? ""), color: String(r.color || "#1463ff"), color2: String(r.color2 || "#05070d"), logos,
  };
}

export const listTemplates = (o: O) =>
  query<TemplateRow>("SELECT id, title, kind, page_count, thumb, updated_at, created_at FROM pd_templates WHERE owner_role = ? AND owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC", [o.role, o.id]);
export const countTemplates = async (o: O) => Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM pd_templates WHERE owner_role = ? AND owner_id = ? AND deleted_at IS NULL", [o.role, o.id]))?.n ?? 0);
export const getTemplate = (o: O, id: number) =>
  one<TemplateRow & { doc: string }>("SELECT id, title, kind, page_count, thumb, doc, updated_at, created_at FROM pd_templates WHERE id = ? AND owner_role = ? AND owner_id = ? AND deleted_at IS NULL", [id, o.role, o.id]);

export const listAssets = (o: O, kind?: string) =>
  query<AssetInfo & { created_at: string }>(
    `SELECT id, kind, name, mime, bytes, width, height, pages, created_at FROM pd_assets WHERE owner_role = ? AND owner_id = ? AND deleted_at IS NULL ${kind ? "AND kind = ?" : ""} ORDER BY id DESC LIMIT 200`,
    kind ? [o.role, o.id, kind] : [o.role, o.id],
  );
export const countAssets = async (o: O) => Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM pd_assets WHERE owner_role = ? AND owner_id = ? AND deleted_at IS NULL", [o.role, o.id]))?.n ?? 0);
export const getAsset = (o: O, id: number) =>
  one<AssetInfo & { stored_path: string }>("SELECT id, kind, name, mime, bytes, width, height, pages, stored_path FROM pd_assets WHERE id = ? AND owner_role = ? AND owner_id = ? AND deleted_at IS NULL", [id, o.role, o.id]);

export const listStarters = (activeOnly = true) =>
  query<StarterRow>(`SELECT id, slug, title, category, description, kind, sort_order, active, doc FROM pd_starters WHERE deleted_at IS NULL ${activeOnly ? "AND active = 1" : ""} ORDER BY sort_order, id`);
export const getStarter = (id: number) => one<StarterRow>("SELECT id, slug, title, category, description, kind, sort_order, active, doc FROM pd_starters WHERE id = ? AND deleted_at IS NULL", [id]);

export const listFonts = (activeOnly = false) => query<FontRow>(`SELECT font_key, label, sort_order, active FROM pd_fonts ${activeOnly ? "WHERE active = 1" : ""} ORDER BY sort_order, font_key`);

export async function stats() {
  const r = await one<{ templates: number; owners: number; assets: number; exports30: number; pages30: number }>(
    `SELECT (SELECT COUNT(*) FROM pd_templates WHERE deleted_at IS NULL) AS templates,
            (SELECT COUNT(*) FROM (SELECT DISTINCT owner_role, owner_id FROM pd_templates WHERE deleted_at IS NULL) x) AS owners,
            (SELECT COUNT(*) FROM pd_assets WHERE deleted_at IS NULL) AS assets,
            (SELECT COUNT(*) FROM pd_exports WHERE created_at > NOW() - INTERVAL 30 DAY) AS exports30,
            (SELECT COALESCE(SUM(pages),0) FROM pd_exports WHERE created_at > NOW() - INTERVAL 30 DAY) AS pages30`,
  );
  return r ?? { templates: 0, owners: 0, assets: 0, exports30: 0, pages30: 0 };
}

export const logExport = (o: O, templateId: number | null, kind: "pdf" | "png" | "bulk", pages: number, bytes: number) =>
  exec("INSERT INTO pd_exports (owner_role, owner_id, template_id, kind, pages, bytes) VALUES (?, ?, ?, ?, ?, ?)", [o.role, o.id, templateId, kind, Math.max(0, pages | 0), Math.max(0, bytes | 0)]);
