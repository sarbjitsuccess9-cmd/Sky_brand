import "server-only";
import { query } from "@/lib/db";
import { PLAN_RANK } from "@/features/home/planRank";
import { resolveImage } from "@/lib/media";
import { formatINR } from "@/lib/format";
import { CHANNEL_JOIN, SELLER_ID_SQL, SELLER_JOINS, SELLER_LIVE_SQL, SELLER_NAME_SQL, SELLER_ROLE_SQL, channelWhere } from "@/features/catalog/channels";
import type { BrandRole, RankCardData, RankItem } from "./types";

// SQL → RankItem[] for each kind. The pools are bounded (a few hundred rows) and scored in scoring.ts.

const ENT_PLAN = `CASE LOWER(COALESCE(NULLIF(e.sky_plan, ''), e.subscription_plan)) ${Object.entries(PLAN_RANK).map(([k, v]) => `WHEN '${k}' THEN ${v}`).join(" ")} ELSE 0 END`;
/** Plan rank 0..6 of whoever sells the product (entrepreneur plan; retail/B2B sellers mapped to the nearest tier). */
export const PLAN_RANK_SQL = `CASE WHEN p.b_vendor_id IS NOT NULL THEN CASE bv.subscription_type WHEN 'enterprise' THEN 5 WHEN 'premium' THEN 3 ELSE 1 END
  WHEN p.eb_vendor_id IS NOT NULL THEN ${ENT_PLAN}
  WHEN vv.id IS NOT NULL THEN LEAST(6, GREATEST(1, CAST(vv.plans AS UNSIGNED))) ELSE 0 END`;
export const BRAND_CREATED_SQL = `COALESCE(e.registration_date, bv.registration_date, vv.date_created)`;
const HL_LIVE = `h.is_active = 1 AND (h.starts_at IS NULL OR h.starts_at <= NOW()) AND (h.ends_at IS NULL OR h.ends_at >= NOW())`;
/** 1 when a live highlight points at this product, its brand or its category (scope is checked later in JS). */
export const HL_PRIORITY_SQL = `(p.id IN (SELECT h.target_id FROM sky_highlights h WHERE ${HL_LIVE} AND h.target_type = 'product')
  OR (${SELLER_ROLE_SQL}, ${SELLER_ID_SQL}) IN (SELECT h.target_role, h.target_id FROM sky_highlights h WHERE ${HL_LIVE} AND h.target_type = 'brand')
  OR p.category_id IN (SELECT h.target_id FROM sky_highlights h WHERE ${HL_LIVE} AND h.target_type = 'category'))`;

type PRow = { id: number; category_id: number | null; brand_role: BrandRole; brand_id: number; brand_name: string; plan_rank: number; views: number; sales: number; uses: number; bayes: number | null; rcount: number; created: string; brand_created: string | null };

export async function productCandidates(o: { whereSql?: string; params?: unknown[]; categoryId?: number | null; limit?: number } = {}): Promise<RankItem[]> {
  let where = o.whereSql;
  const params = [...(o.params ?? [])];
  if (!where) {
    where = `WHERE p.delete_flag = 0 AND p.status = 1 AND ${SELLER_LIVE_SQL} AND ${channelWhere("retail_shop")}${o.categoryId ? " AND p.category_id = ?" : ""}`;
    if (o.categoryId) params.push(o.categoryId);
  }
  const rows = await query<PRow>(
    `SELECT p.id, p.category_id, ${SELLER_ROLE_SQL} AS brand_role, ${SELLER_ID_SQL} AS brand_id, ${SELLER_NAME_SQL} AS brand_name, ${PLAN_RANK_SQL} AS plan_rank,
            p.total_views * 0.2 + p.month_views + p.week_views * 2 + p.today_views * 3 AS views,
            COALESCE(st.sales_30d, 0) AS sales, COALESCE(st.uses_total, 0) AS uses,
            CASE WHEN COALESCE(rs.rating_count, 0) > 0 THEN rs.bayes ELSE rb.bayes END AS bayes, COALESCE(rs.rating_count, 0) AS rcount,
            p.date_created AS created, ${BRAND_CREATED_SQL} AS brand_created
     FROM product_list p
     LEFT JOIN category_list c ON c.id = p.category_id
     ${SELLER_JOINS} ${CHANNEL_JOIN}
     LEFT JOIN sky_rank_stats st ON st.target_type = 'product' AND st.target_id = p.id
     LEFT JOIN sky_rating_summary rs ON rs.target_type = 'product' AND rs.target_role = '' AND rs.target_id = p.id
     LEFT JOIN sky_rating_summary rb ON rb.target_type = 'business' AND rb.target_role = ${SELLER_ROLE_SQL} AND rb.target_id = ${SELLER_ID_SQL}
     ${where}
     ORDER BY ${HL_PRIORITY_SQL} DESC, p.total_views DESC LIMIT ?`,
    [...params, o.limit ?? 400],
  );
  return rows.map((r) => ({
    kind: "product",
    id: Number(r.id),
    brandRole: r.brand_role,
    brandId: Number(r.brand_id),
    brandName: r.brand_name,
    isSky: r.brand_role === "sky",
    planRank: Number(r.plan_rank),
    views: Number(r.views),
    sales: Number(r.sales),
    uses: Number(r.uses),
    rating: r.bayes == null ? null : Number(r.bayes),
    ratingCount: Number(r.rcount),
    createdAt: r.created,
    brandCreatedAt: r.brand_created,
    categoryId: r.category_id == null ? null : Number(r.category_id),
  }));
}

export type Cand = { item: RankItem; card: RankCardData };
const hits = (kind: string) => `(SELECT COUNT(*) FROM sky_view_hits vh WHERE vh.kind = 'view' AND vh.scope_key = CONCAT('${kind}:', X.id) AND vh.created_at >= NOW() - INTERVAL 30 DAY)`;
const SUMMARY = (type: string) => `LEFT JOIN sky_rating_summary rs ON rs.target_type = '${type}' AND rs.target_role = '' AND rs.target_id = X.id`;

/** Services = experts (consultants). */
export async function serviceCandidates(limit = 200): Promise<Cand[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT X.id, X.slug, X.name, X.title, X.photo, X.city, X.created_at, X.owner_role, X.owner_id, X.sessions_done, X.free_first_session,
            ${hits("service")} AS views, COALESCE(st.sales_30d, 0) AS sales, COALESCE(st.uses_total, 0) AS uses, rs.bayes, COALESCE(rs.rating_count, 0) AS rcount,
            e.business_name, e.registration_date, (CASE LOWER(COALESCE(NULLIF(e.sky_plan, ''), e.subscription_plan)) ${Object.entries(PLAN_RANK).map(([k, v]) => `WHEN '${k}' THEN ${v}`).join(" ")} ELSE 0 END) AS plan_rank
     FROM consultants X ${SUMMARY("consultant")}
     LEFT JOIN sky_rank_stats st ON st.target_type = 'consultant' AND st.target_id = X.id
     LEFT JOIN eb_vendor_list e ON X.owner_role = 'entrepreneur' AND e.id = X.owner_id
     WHERE X.is_active = 1 AND X.listing_status = 'approved' ORDER BY X.sessions_done DESC LIMIT ?`,
    [limit],
  );
  return rows.map((r) => {
    const sky = !r.owner_role;
    const role = (sky ? "sky" : String(r.owner_role) === "entrepreneur" ? "entrepreneur" : String(r.owner_role)) as BrandRole;
    const rating = r.bayes == null ? null : Number(r.bayes);
    return {
      item: { kind: "service", id: Number(r.id), brandRole: role, brandId: sky ? 0 : Number(r.owner_id), brandName: sky ? "Sky Brand" : String(r.business_name ?? r.name), isSky: sky, planRank: Number(r.plan_rank), views: Number(r.views), sales: Number(r.sales), uses: Number(r.uses) + Number(r.sessions_done) / 10, rating, ratingCount: Number(r.rcount), createdAt: String(r.created_at), brandCreatedAt: r.registration_date ? String(r.registration_date) : null, categoryId: null },
      card: { kind: "service", id: Number(r.id), title: String(r.name), subtitle: `${r.title}${r.city ? ` · ${r.city}` : ""}`, image: resolveImage(r.photo as string | null), href: `/experts/${r.slug}`, priceLabel: Number(r.free_first_session) ? "First session free" : null, rating, ratingCount: Number(r.rcount) },
    };
  });
}

/** Courses = Sky Academy tutorials. */
export async function courseCandidates(limit = 200): Promise<Cand[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT X.id, X.slug, X.title, X.summary, X.cover, X.thumbnail, X.price, X.is_featured, X.created_at,
            ${hits("course")} AS views, COALESCE(st.sales_30d, 0) AS sales, COALESCE(st.uses_total, 0) AS uses, rs.bayes, COALESCE(rs.rating_count, 0) AS rcount
     FROM tutorials X ${SUMMARY("course")}
     LEFT JOIN sky_rank_stats st ON st.target_type = 'course' AND st.target_id = X.id
     WHERE X.status = 1 ORDER BY X.is_featured DESC, X.sort_order LIMIT ?`,
    [limit],
  );
  return rows.map((r) => {
    const rating = r.bayes == null ? null : Number(r.bayes);
    return {
      item: { kind: "course", id: Number(r.id), brandRole: "sky", brandId: 0, brandName: "Sky Academy", isSky: true, planRank: 0, views: Number(r.views) + Number(r.is_featured) * 5, sales: Number(r.sales), uses: Number(r.uses), rating, ratingCount: Number(r.rcount), createdAt: String(r.created_at), brandCreatedAt: null, categoryId: null },
      card: { kind: "course", id: Number(r.id), title: String(r.title), subtitle: String(r.summary ?? "Sky Academy"), image: resolveImage((r.cover || r.thumbnail) as string | null), href: `/learn/${r.slug}`, priceLabel: Number(r.price) > 0 ? formatINR(r.price) : "Free", rating, ratingCount: Number(r.rcount) },
    };
  });
}

/** Webinars & events = upcoming published rows of `webinars`. */
export async function webinarCandidates(limit = 100): Promise<Cand[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT X.id, X.slug, X.title, X.subtitle, X.cover, X.price, X.is_promoted, X.promo_weight, X.starts_at, X.host_type, X.host_ref_id, X.host_name, X.created_at,
            ${hits("webinar")} AS views, COALESCE(st.uses_total, 0) AS uses, rs.bayes, COALESCE(rs.rating_count, 0) AS rcount
     FROM webinars X ${SUMMARY("webinar")}
     LEFT JOIN sky_rank_stats st ON st.target_type = 'webinar' AND st.target_id = X.id
     WHERE X.status = 'published' AND X.starts_at >= NOW() ORDER BY X.starts_at LIMIT ?`,
    [limit],
  ).catch(() => []);
  return rows.map((r) => {
    const sky = r.host_type === "staff";
    const rating = r.bayes == null ? null : Number(r.bayes);
    return {
      item: { kind: "webinar", id: Number(r.id), brandRole: sky ? "sky" : r.host_type === "entrepreneur" ? "entrepreneur" : "sky", brandId: sky || r.host_type !== "entrepreneur" ? 0 : Number(r.host_ref_id), brandName: String(r.host_name ?? "Sky Brand"), isSky: sky, planRank: 0, views: Number(r.views) + Number(r.promo_weight ?? 0), sales: 0, uses: Number(r.uses), rating, ratingCount: Number(r.rcount), createdAt: String(r.created_at), brandCreatedAt: null, categoryId: null },
      card: { kind: "webinar", id: Number(r.id), title: String(r.title), subtitle: String(r.subtitle ?? ""), image: resolveImage(r.cover as string | null), href: `/webinars/${r.slug}`, priceLabel: Number(r.price) > 0 ? formatINR(r.price) : "Free", rating, ratingCount: Number(r.rcount) },
    };
  });
}
