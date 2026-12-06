import "server-only";
import { query } from "@/lib/db";
import type { Highlight } from "./types";

// Admin / owner reads for highlights, price list and campaigns.

const NAME_SQL = `CASE h.target_type
  WHEN 'product' THEN (SELECT SUBSTRING(name, 1, 60) FROM product_list WHERE id = h.target_id)
  WHEN 'course' THEN (SELECT title FROM tutorials WHERE id = h.target_id)
  WHEN 'service' THEN (SELECT name FROM consultants WHERE id = h.target_id)
  WHEN 'webinar' THEN (SELECT title FROM webinars WHERE id = h.target_id)
  WHEN 'category' THEN (SELECT name FROM category_list WHERE id = h.target_id)
  WHEN 'brand' THEN CASE h.target_role WHEN 'entrepreneur' THEN (SELECT business_name FROM eb_vendor_list WHERE id = h.target_id)
                                       WHEN 'retailer' THEN (SELECT COALESCE(NULLIF(company_name, ''), name) FROM b_vendor_list WHERE id = h.target_id)
                                       WHEN 'vendor' THEN (SELECT shop_name FROM vendor_list WHERE id = h.target_id) ELSE 'Sky Brand (own listings)' END
  ELSE 'Page' END`;

export type HighlightRow = Highlight & { target_name: string | null; impressions: number; clicks: number };

export async function listHighlights(o: { source?: string; ownerRole?: string; ownerId?: number } = {}): Promise<HighlightRow[]> {
  const w: string[] = [];
  const p: unknown[] = [];
  if (o.source === "ads") w.push("h.source = 'ad_campaign'");
  else if (o.source === "admin") w.push("h.source <> 'ad_campaign'");
  if (o.ownerRole) (w.push("h.owner_role = ? AND h.owner_id = ?"), p.push(o.ownerRole, o.ownerId ?? 0));
  const rows = await query<HighlightRow>(
    `SELECT h.*, ${NAME_SQL} AS target_name,
       COALESCE((SELECT SUM(s.impressions) FROM sky_highlight_stats s WHERE s.highlight_id = h.id), 0) AS impressions,
       COALESCE((SELECT SUM(s.clicks) FROM sky_highlight_stats s WHERE s.highlight_id = h.id), 0) AS clicks
     FROM sky_highlights h ${w.length ? `WHERE ${w.join(" AND ")}` : ""} ORDER BY h.is_active DESC, h.weight DESC, h.id DESC LIMIT 300`,
    p,
  );
  return rows.map((r) => ({ ...r, impressions: Number(r.impressions), clicks: Number(r.clicks) }));
}

export type Option = { value: string; label: string };
export type TargetOptions = { brand: Option[]; product: Option[]; course: Option[]; service: Option[]; webinar: Option[]; category: Option[] };

export async function targetOptions(): Promise<TargetOptions> {
  const [ent, ret, ven, prod, course, svc, web, cat] = await Promise.all([
    query<{ id: number; n: string }>("SELECT id, business_name AS n FROM eb_vendor_list WHERE is_active = 1 AND business_name IS NOT NULL ORDER BY business_name LIMIT 300"),
    query<{ id: number; n: string }>("SELECT id, COALESCE(NULLIF(company_name, ''), name) AS n FROM b_vendor_list WHERE COALESCE(is_active, 1) = 1 ORDER BY n LIMIT 300"),
    query<{ id: number; n: string }>("SELECT id, shop_name AS n FROM vendor_list WHERE delete_flag = 0 AND status = 1 ORDER BY shop_name LIMIT 300"),
    query<{ id: number; n: string }>("SELECT id, SUBSTRING(name, 1, 60) AS n FROM product_list WHERE delete_flag = 0 AND status = 1 ORDER BY total_views DESC LIMIT 400"),
    query<{ id: number; n: string }>("SELECT id, title AS n FROM tutorials WHERE status = 1 ORDER BY title"),
    query<{ id: number; n: string }>("SELECT id, name AS n FROM consultants WHERE is_active = 1 ORDER BY name"),
    query<{ id: number; n: string }>("SELECT id, title AS n FROM webinars WHERE status = 'published' ORDER BY starts_at DESC LIMIT 100").catch(() => []),
    query<{ id: number; n: string }>("SELECT id, name AS n FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
  ]);
  const o = (rows: { id: number; n: string }[], f: (id: number) => string = String): Option[] => rows.map((r) => ({ value: f(r.id), label: `${r.n} · #${r.id}` }));
  return {
    brand: [{ value: "sky:0", label: "Sky Brand (all own listings)" }, ...o(ent, (i) => `entrepreneur:${i}`).map((x) => ({ ...x, label: `${x.label} — business` })), ...o(ret, (i) => `retailer:${i}`).map((x) => ({ ...x, label: `${x.label} — retail seller` })), ...o(ven, (i) => `vendor:${i}`).map((x) => ({ ...x, label: `${x.label} — B2B seller` }))],
    product: o(prod), course: o(course), service: o(svc), webinar: o(web), category: o(cat),
  };
}

export type PriceRow = { slot: string; label: string; description: string | null; price_per_day: number; min_days: number; max_days: number; weight: number; target_types: string; is_active: number; sort_order: number };
export const listPromoPrices = (activeOnly = false) =>
  query<PriceRow>(`SELECT * FROM sky_promo_prices ${activeOnly ? "WHERE is_active = 1" : ""} ORDER BY sort_order, slot`);

export type PromotionRow = { id: number; owner_role: string; owner_id: number; target_type: string; target_id: number; slot: string; scope: string; scope_value: string; days: number; free_days: number; amount: number; status: string; starts_at: string | null; ends_at: string | null; created_at: string; target_name: string | null; impressions: number; clicks: number; owner_name: string | null };

export async function listPromotions(o: { ownerRole?: string; ownerId?: number } = {}): Promise<PromotionRow[]> {
  const where = o.ownerRole ? "WHERE pr.owner_role = ? AND pr.owner_id = ?" : "";
  const rows = await query<PromotionRow>(
    `SELECT pr.*, COALESCE(h.impressions, 0) AS impressions, COALESCE(h.clicks, 0) AS clicks,
       CASE pr.target_type WHEN 'product' THEN (SELECT SUBSTRING(name, 1, 60) FROM product_list WHERE id = pr.target_id)
                           WHEN 'course' THEN (SELECT title FROM tutorials WHERE id = pr.target_id) ELSE 'Your brand' END AS target_name,
       CASE pr.owner_role WHEN 'entrepreneur' THEN (SELECT business_name FROM eb_vendor_list WHERE id = pr.owner_id)
                          WHEN 'retailer' THEN (SELECT COALESCE(NULLIF(company_name, ''), name) FROM b_vendor_list WHERE id = pr.owner_id)
                          WHEN 'vendor' THEN (SELECT shop_name FROM vendor_list WHERE id = pr.owner_id) END AS owner_name
     FROM sky_promotions pr
     LEFT JOIN (SELECT highlight_id, SUM(impressions) AS impressions, SUM(clicks) AS clicks FROM sky_highlight_stats GROUP BY highlight_id) h ON h.highlight_id = pr.highlight_id
     ${where} ORDER BY pr.id DESC LIMIT 100`,
    o.ownerRole ? [o.ownerRole, o.ownerId ?? 0] : [],
  );
  return rows.map((r) => ({ ...r, amount: Number(r.amount), impressions: Number(r.impressions), clicks: Number(r.clicks) }));
}
