import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { memo } from "@/lib/memo";
import { getSettings } from "@/lib/settings";
import { saleBadgesFor, type SaleBadgeInfo } from "@/features/sales/queries";
import { getBillingFor } from "@/features/sales/billing";
import type { ProductBilling } from "@/features/sales/billing-label";
import { resolveImage } from "@/lib/media";
import { currentAudience, storeListedSql } from "@/features/privacy/prefs";
import { rankedOrderBy } from "@/features/visibility/sql";
import type { HighlightLabel } from "@/features/visibility/types";
import { CHANNEL_JOIN, CHANNEL_SQL, channelWhere, SELLER_ID_SQL, SELLER_JOINS, SELLER_LIVE_SQL, SELLER_NAME_SQL, SELLER_ROLE_SQL, type Channel, type ChannelView, type SellerRole } from "./channels";

const fixImage = <T extends { image_path: string }>(r: T): T => ({ ...r, image_path: resolveImage(r.image_path) });

// Read-side SQL for products, categories and banners. Used by Home, Shop, Storefronts and Engine.
// Tables: product_list, category_list, product_image, product_reviews, banners, homepage_features, eb_vendor_list, user_websites.

export type ProductCardData = {
  id: number;
  name: string;
  headline: string | null;
  price: string;
  reg_price: string;
  image_path: string;
  rating: string;
  review_count: number;
  total_views: number;
  stock: string;
  category_id: number | null;
  category_name: string | null;
  eb_vendor_id: number | null;
  seller_name: string;
  seller_slug: string | null;
  is_trending: number;
  is_featured: number;
  is_spotlight: number;
  delivery_free: number;
  tags: string;
  pack_name: string;
  seller_role?: SellerRole; // sky | entrepreneur | vendor | retailer
  seller_id?: number;
  channel?: Channel; // retail | b2b | mlm_special (see channels.ts)
  sale?: SaleBadgeInfo; // approved entry in a live/upcoming sale (src/features/sales)
  billing?: ProductBilling; // one_time | monthly | quarterly | yearly
  moq?: number | null; // b2b minimum order quantity
  mlm_commission?: number | null; // mlm_special: commission credited on purchase
  promo?: { label: HighlightLabel; hid: number | null }; // set by the ranked listing: why this card was pinned (Sponsored / Featured / Sky Brand)
};

export type ProductFilters = {
  categoryId?: number;
  subId?: number; // product_list.sub_id → sub_category.id
  ebVendorId?: number;
  sellerRole?: "vendor" | "retailer"; // with sellerId: products of a Seller Hub seller
  sellerId?: number;
  search?: string;
  flag?: "trending" | "featured" | "spotlight" | "deals";
  b2b?: boolean; // shortcut for view: "b2b"
  /** Which listing this is. Default: "retail_shop" for marketplace lists; every channel when ebVendorId/includeHidden is set (own store, Engine). */
  view?: ChannelView | "any";
  minPrice?: number;
  maxPrice?: number;
  sort?: "ranked" | "popular" | "new" | "price_asc" | "price_desc" | "discount" | "rating"; // ranked = highlighted → plan/Sky/popularity/rating (default on marketplace lists)
  ids?: number[]; // only these products
  state?: string; // location context for state/city scoped highlights
  city?: string;
  limit?: number;
  offset?: number;
  includeHidden?: boolean; // Engine/Admin: include status=0 products
  /** Sample storefront products (is_sample = 1, status 2): only the sample-aware pages ask for these (see features/business/samples.ts). */
  sample?: boolean;
};

const PRICE = "CAST(p.price AS DECIMAL(12,2))";
const REG = "CAST(p.reg_price AS DECIMAL(12,2))";

const SELECT_CARD = `
  SELECT p.id, p.name, p.headline, p.price, p.reg_price, p.image_path, p.rating, p.total_views, p.stock,
         p.category_id, c.name AS category_name, p.eb_vendor_id,
         ${SELLER_NAME_SQL} AS seller_name, ${SELLER_ROLE_SQL} AS seller_role, ${SELLER_ID_SQL} AS seller_id,
         (SELECT w.subdomain FROM user_websites w WHERE w.user_id = p.eb_vendor_id AND w.is_published = 1 ORDER BY w.id LIMIT 1) AS seller_slug,
         p.is_trending, p.is_featured, p.is_spotlight, p.delivery_free, p.tags, p.pack_name,
         ${CHANNEL_SQL} AS channel, pc.moq, pc.mlm_commission,
         (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 1) AS review_count
  FROM product_list p
  LEFT JOIN category_list c ON c.id = p.category_id
  ${SELLER_JOINS}
  ${CHANNEL_JOIN}`;

function where(f: ProductFilters): { sql: string; params: unknown[] } {
  const w: string[] = ["p.delete_flag = 0"];
  const params: unknown[] = [];
  if (f.sample) w.push("p.is_sample = 1", "p.status = 2");
  else if (!f.includeHidden) w.push("p.status = 1", SELLER_LIVE_SQL);
  const view = f.view ?? (f.b2b ? "b2b" : f.ebVendorId || f.sellerId || f.includeHidden || f.sample ? "any" : "retail_shop");
  if (view !== "any") w.push(channelWhere(view));
  if (f.ids) (w.push(f.ids.length ? "p.id IN (?)" : "1 = 0"), f.ids.length && params.push(f.ids));
  if (f.categoryId) (w.push("p.category_id = ?"), params.push(f.categoryId));
  if (f.subId) (w.push("p.sub_id = ?"), params.push(f.subId));
  if (f.ebVendorId) (w.push("p.eb_vendor_id = ?"), params.push(f.ebVendorId));
  if (f.sellerId && f.sellerRole === "vendor") (w.push("p.vendor_id = ?"), params.push(f.sellerId));
  if (f.sellerId && f.sellerRole === "retailer") (w.push("p.b_vendor_id = ?"), params.push(f.sellerId));
  if (f.search) {
    w.push("(p.name LIKE ? OR p.tags LIKE ? OR p.headline LIKE ? OR c.name LIKE ? OR e.business_name LIKE ? OR bv.company_name LIKE ? OR vv.shop_name LIKE ?)");
    const s = `%${f.search}%`;
    params.push(s, s, s, s, s, s, s);
  }
  if (f.flag === "trending") w.push("p.is_trending = 1");
  if (f.flag === "featured") w.push("p.is_featured = 1");
  if (f.flag === "spotlight") w.push("p.is_spotlight = 1");
  if (f.flag === "deals") w.push(`${REG} > ${PRICE}`);
  if (f.minPrice) (w.push(`${PRICE} >= ?`), params.push(f.minPrice));
  if (f.maxPrice) (w.push(`${PRICE} <= ?`), params.push(f.maxPrice));
  return { sql: `WHERE ${w.join(" AND ")}`, params };
}

const ORDER: Record<NonNullable<ProductFilters["sort"]>, string> = {
  ranked: "p.total_views DESC",
  popular: "p.total_views DESC",
  new: "p.date_created DESC",
  price_asc: `${PRICE} ASC`,
  price_desc: `${PRICE} DESC`,
  discount: `(${REG} - ${PRICE}) / NULLIF(${REG}, 0) DESC`,
  rating: "CAST(p.rating AS DECIMAL(3,1)) DESC, p.total_views DESC",
};

export async function listProducts(f: ProductFilters = {}): Promise<ProductCardData[]> {
  const { sql, params } = where(f);
  // Marketplace lists (no store, no admin view, no id list) default to the ranked order; everything else keeps "popular".
  const marketplace = !f.ebVendorId && !f.includeHidden && !f.ids && (f.view === undefined || f.view === "retail_shop");
  const sort = f.sort ?? (f.flag === "deals" ? "discount" : marketplace ? "ranked" : "popular");
  let order = ORDER[sort];
  let orderParams: unknown[] = [];
  let promoted: Awaited<ReturnType<typeof rankedOrderBy>>["promoted"] | undefined;
  if (sort === "ranked") {
    try {
      const r = await rankedOrderBy({ whereSql: sql, params, ctx: { slot: f.search ? "search_top" : f.categoryId ? "category_top" : "search_top", categoryId: f.categoryId ?? null, state: f.state, city: f.city }, pin: marketplace });
      order = r.sql;
      orderParams = r.params;
      promoted = r.promoted;
    } catch {
      order = ORDER.popular; // ranking must never break a listing
    }
  }
  const rows = await query<ProductCardData>(`${SELECT_CARD} ${sql} ORDER BY ${order}, p.id DESC LIMIT ? OFFSET ?`, [
    ...params,
    ...orderParams,
    f.limit ?? 24,
    f.offset ?? 0,
  ]);
  const ids = rows.map((r) => r.id);
  // Sale badges + billing cycles are optional extras: a failure here must never break a product listing.
  const [badges, billing] = await Promise.all([saleBadgesFor(ids).catch(() => ({})), getBillingFor(ids).catch(() => ({}))]);
  return rows.map((r) =>
    fixImage({
      ...r,
      moq: r.moq == null ? null : Number(r.moq),
      mlm_commission: r.mlm_commission == null ? null : Number(r.mlm_commission),
      sale: (badges as Record<number, SaleBadgeInfo>)[r.id],
      billing: (billing as Record<number, ProductBilling>)[r.id],
      promo: promoted?.get(r.id) && promoted.get(r.id)!.label ? { label: promoted.get(r.id)!.label!, hid: promoted.get(r.id)!.highlightId } : undefined,
    }),
  );
}

export async function countProducts(f: ProductFilters = {}): Promise<number> {
  const { sql, params } = where(f);
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM product_list p LEFT JOIN category_list c ON c.id = p.category_id ${SELLER_JOINS} ${CHANNEL_JOIN} ${sql}`,
    params,
  );
  return Number(r?.n ?? 0);
}

export type ProductDetail = ProductCardData & {
  description: string;
  key_text: string | null;
  has_variants: number;
  variant_options: string | null;
  sku: string;
  pack_info: string;
  warranty: string;
  tax: string;
  date_created: string;
  images: string[];
  seller_city: string | null;
  seller_logo: string | null;
  /** 1 = sample product (browse-only, never indexed or sold). */
  is_sample: number;
};

// generateMetadata() and the page both load the product: one query pair per request.
export const getProduct = cache(async (id: number): Promise<ProductDetail | null> => {
  const p = await one<ProductCardData & Omit<ProductDetail, "images">>(
    `SELECT x.*, pl.description, pl.key_text, pl.has_variants, pl.variant_options, pl.sku, pl.pack_info, pl.warranty, pl.tax, pl.date_created, pl.is_sample, e2.business_city AS seller_city, e2.profile_image AS seller_logo
     FROM (${SELECT_CARD} WHERE p.id = ? AND p.delete_flag = 0) x
     JOIN product_list pl ON pl.id = x.id
     LEFT JOIN eb_vendor_list e2 ON e2.id = x.eb_vendor_id`,
    [id],
  );
  if (!p) return null;
  const imgs = await query<{ image_url: string }>("SELECT image_url FROM product_image WHERE product_id = ? ORDER BY image_order, id", [String(id)]);
  const raw = [...String(p.image_path ?? "").split("|"), ...imgs.map((i) => i.image_url)].map((x) => x.trim()).filter((x) => x && x !== "0");
  const images = Array.from(new Set(raw.map((x) => resolveImage(x))));
  return { ...p, image_path: resolveImage(p.image_path), images: images.length ? images : [resolveImage(null)] };
});

export type Review = { id: number; name: string; rating: number; title: string | null; review: string; verified_purchase: number; created_at: string };
export async function getReviews(productId: number, limit = 10): Promise<Review[]> {
  return query<Review>(
    "SELECT id, name, rating, title, review, verified_purchase, created_at FROM product_reviews WHERE product_id = ? AND status = 1 ORDER BY created_at DESC LIMIT ?",
    [productId, limit],
  );
}

export type Category = { id: number; name: string; description: string; image: string | null; product_count: number };

/** Marketplace categories (not an entrepreneur's private ones). */
// Shared in-process cache: category edits show at once (tagged with category_list); the product_count badge can trail new/removed
// products by up to 30 s (product_list is written on every product view, so it is deliberately not a cache tag).
export const listCategories = cache(async (): Promise<Category[]> =>
  memo("catalog:categories", 30_000, async () => {
    const rows = await query<Category>(
      `SELECT c.id, c.name, c.description, c.image,
              (SELECT COUNT(*) FROM product_list p WHERE p.category_id = c.id AND p.status = 1 AND p.delete_flag = 0) AS product_count
       FROM category_list c
       WHERE c.status = 1 AND c.delete_flag = 0 AND c.eb_vendor_id IS NULL
       ORDER BY c.sort_order, c.name`,
    );
    return rows.map((c) => ({ ...c, image: resolveImage(c.image) }));
  }, ["category_list"]));

export async function getCategory(id: number): Promise<Category | null> {
  const all = await listCategories();
  return all.find((c) => c.id === id) ?? (await one<Category>("SELECT id, name, description, image, 0 AS product_count FROM category_list WHERE id = ? AND delete_flag = 0", [id]));
}

export type Banner = {
  id: number;
  zone: "hero" | "spotlight" | "advert";
  image_path: string;
  eyebrow: string | null;
  title: string;
  subtitle: string | null;
  price: number | null;
  old_price: number | null;
  link: string;
};
export const getBanners = cache(async (zone: Banner["zone"]): Promise<Banner[]> =>
  memo(`catalog:banners:${zone}`, 30_000, async () => {
    const rows = await query<Banner>(
      "SELECT id, zone, image_path, eyebrow, title, subtitle, price, old_price, link FROM banners WHERE zone = ? AND status = 1 ORDER BY sort_order, id",
      [zone],
    );
    return rows.map(fixImage);
  }, ["banners"]));

export type Feature = { id: number; icon: string; title: string; subtitle: string | null };
export const getHomeFeatures = cache(async (): Promise<Feature[]> =>
  memo("catalog:home_features", 30_000, () => query<Feature>("SELECT id, icon, title, subtitle FROM homepage_features WHERE status = 1 ORDER BY sort_order, id"), ["homepage_features"]));

export type StorefrontCard = {
  user_id: number;
  business_name: string;
  business_city: string | null;
  business_category: string | null;
  profile_image: string | null;
  subdomain: string;
  title: string;
  settings: string | null;
  product_count: number;
  order_count: number;
};
/** Live entrepreneur storefronts — used by "businesses like yours" feeds. Marketing feed: only stores that chose to be public (privacy). */
export async function listStorefronts(limit = 8): Promise<StorefrontCard[]> {
  return query<StorefrontCard>(
    `SELECT e.id AS user_id, e.business_name, e.business_city, e.business_category, e.profile_image, w.subdomain, w.title, w.settings,
            (SELECT COUNT(*) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.status = 1) AS product_count,
            (SELECT COUNT(*) FROM order_list o WHERE o.source_user_id = e.id) AS order_count
     FROM eb_vendor_list e
     JOIN user_websites w ON w.user_id = e.id AND w.is_published = 1
     WHERE e.is_active = 1 AND ${storeListedSql("marketing", "e.id")}
     ORDER BY e.is_featured DESC, order_count DESC
     LIMIT ?`,
    [limit],
  );
}

export type BusinessModule = { id: number; module_key: string; name: string; description: string | null; category: string | null; tags: string | null; is_featured: number };
export const listBusinessModules = cache(async (): Promise<BusinessModule[]> =>
  memo("catalog:business_modules", 30_000, () =>
    query<BusinessModule>("SELECT id, module_key, name, description, category, tags, is_featured FROM business_modules WHERE is_active = 1 ORDER BY display_order, id"),
  ["business_modules"]));

/* ── Category page extras ─────────────────────────────────────────────────────────────── */

export type Subcategory = { id: number; name: string; product_count: number };
/** Legacy sub_category rows (primary_id = category_list.id) that have live products or are active. */
export async function listSubcategories(categoryId: number): Promise<Subcategory[]> {
  return query<Subcategory>(
    `SELECT s.id, s.sc_name AS name,
            (SELECT COUNT(*) FROM product_list p WHERE p.sub_id = s.id AND p.status = 1 AND p.delete_flag = 0) AS product_count
     FROM sub_category s WHERE s.primary_id = ? AND s.status = 1 AND s.delete_flag = 0 ORDER BY s.sc_name LIMIT 30`,
    [categoryId],
  ).catch(() => [] as Subcategory[]);
}

/** Most-used product tags in a category — chips when the category has no sub-categories. */
export async function topTagsInCategory(categoryId: number, limit = 12): Promise<string[]> {
  const rows = await query<{ tags: string | null }>(
    "SELECT tags FROM product_list WHERE category_id = ? AND status = 1 AND delete_flag = 0 AND tags IS NOT NULL AND tags <> '' LIMIT 400",
    [categoryId],
  );
  const counts = new Map<string, number>();
  for (const r of rows)
    for (const raw of String(r.tags).split(",")) {
      const t = raw.trim().toLowerCase();
      if (t.length >= 3 && t.length <= 28) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([t]) => t);
}

export type CategoryStats = { products: number; sellers: number; rating: number; minPrice: number; maxPrice: number; deals: number };
export async function categoryStats(categoryId: number): Promise<CategoryStats> {
  const r = await one<{ products: number; sellers: number; rating: number | null; min_price: number | null; max_price: number | null; deals: number }>(
    `SELECT COUNT(*) AS products, COUNT(DISTINCT COALESCE(p.eb_vendor_id, -p.vendor_id)) AS sellers,
            AVG(NULLIF(CAST(p.rating AS DECIMAL(3,1)), 0)) AS rating,
            MIN(${PRICE}) AS min_price, MAX(${PRICE}) AS max_price,
            SUM(${REG} > ${PRICE}) AS deals
     FROM product_list p WHERE p.category_id = ? AND p.status = 1 AND p.delete_flag = 0`,
    [categoryId],
  );
  return {
    products: Number(r?.products ?? 0),
    sellers: Number(r?.sellers ?? 0),
    rating: Number(r?.rating ?? 0),
    minPrice: Math.floor(Number(r?.min_price ?? 0)),
    maxPrice: Math.ceil(Number(r?.max_price ?? 0)),
    deals: Number(r?.deals ?? 0),
  };
}

export type CategorySeller = { id: number; name: string; city: string | null; logo: string | null; slug: string | null; products: number; rating: number; banner: string };
/** Entrepreneurs with the most live products in a category (their storefront links where published). */
export async function topSellersInCategory(categoryId: number, limit = 8): Promise<CategorySeller[]> {
  const listed = storeListedSql(await currentAudience(), "e.id"); // privacy: only businesses that chose to be listed for this viewer
  const rows = await query<{ id: number; name: string; city: string | null; logo: string | null; slug: string | null; products: number; rating: number | null; banner: string | null }>(
    `SELECT e.id, e.business_name AS name, e.business_city AS city, e.profile_image AS logo,
            (SELECT w.subdomain FROM user_websites w WHERE w.user_id = e.id AND w.is_published = 1 ORDER BY w.id LIMIT 1) AS slug,
            COUNT(p.id) AS products, AVG(NULLIF(CAST(p.rating AS DECIMAL(3,1)), 0)) AS rating,
            (SELECT p2.image_path FROM product_list p2 WHERE p2.eb_vendor_id = e.id AND p2.category_id = ? AND p2.status = 1 AND p2.delete_flag = 0 ORDER BY p2.total_views DESC LIMIT 1) AS banner
     FROM product_list p JOIN eb_vendor_list e ON e.id = p.eb_vendor_id AND e.is_active = 1
     WHERE p.category_id = ? AND p.status = 1 AND p.delete_flag = 0 AND ${listed}
     GROUP BY e.id, e.business_name, e.business_city, e.profile_image
     ORDER BY products DESC, rating DESC LIMIT ?`,
    [categoryId, categoryId, limit],
  );
  return rows.map((r) => ({
    ...r,
    name: r.name || "Sky seller",
    logo: r.logo ? resolveImage(r.logo) : null,
    banner: resolveImage(r.banner),
    products: Number(r.products),
    rating: Number(r.rating ?? 0),
  }));
}


/** Products often bought with this one (same order), padded with top-rated items of its category. Max `limit`. */
export async function boughtTogether(productId: number, categoryId: number | null, limit = 3): Promise<ProductCardData[]> {
  const rows = await query<{ product_id: number; n: number }>(
    `SELECT i2.product_id, COUNT(*) AS n
     FROM order_items i1 JOIN order_items i2 ON i2.order_id = i1.order_id AND i2.product_id <> i1.product_id
     WHERE i1.product_id = ? GROUP BY i2.product_id ORDER BY n DESC LIMIT 12`,
    [productId],
  );
  const ids = rows.map((r) => r.product_id);
  const byId = new Map<number, ProductCardData>((ids.length ? await productsByIdsSimple(ids) : []).map((x) => [x.id, x]));
  const out = ids.map((id) => byId.get(id)).filter((x): x is ProductCardData => !!x).slice(0, limit);
  if (out.length < limit && categoryId) {
    const pad = await listProducts({ categoryId, limit: limit + 4, sort: "rating" });
    for (const x of pad) if (x.id !== productId && !out.some((o) => o.id === x.id) && out.length < limit) out.push(x);
  }
  return out;
}

async function productsByIdsSimple(ids: number[]): Promise<ProductCardData[]> {
  const rows = await query<ProductCardData>(`${SELECT_CARD} WHERE p.id IN (?) AND p.delete_flag = 0 AND p.status = 1 AND ${SELLER_LIVE_SQL}`, [ids]);
  return rows.map((r) => fixImage({ ...r, moq: r.moq == null ? null : Number(r.moq), mlm_commission: r.mlm_commission == null ? null : Number(r.mlm_commission) }));
}

export type SellerCard = { name: string; role: SellerRole; since: string | null; rating: number; reviews: number; products: number };

/** Public seller facts for the product page — brand, member since, rating. Never contact details. */
export async function getSellerCard(role: SellerRole, id: number, name: string): Promise<SellerCard> {
  const own = role === "entrepreneur" ? "p.eb_vendor_id = ?" : role === "retailer" ? "p.b_vendor_id = ?" : role === "vendor" ? "p.vendor_id = ?" : "(COALESCE(p.vendor_id, 0) = 0 AND p.eb_vendor_id IS NULL AND p.b_vendor_id IS NULL) AND ? = 0";
  const sinceSql =
    role === "entrepreneur" ? "SELECT registration_date AS d FROM eb_vendor_list WHERE id = ?"
    : role === "retailer" ? "SELECT registration_date AS d FROM b_vendor_list WHERE id = ?"
    : role === "vendor" ? "SELECT date_created AS d FROM vendor_list WHERE id = ?"
    : null;
  const [r, c, since] = await Promise.all([
    one<{ avg: number | null; n: number }>(`SELECT AVG(r.rating) AS avg, COUNT(*) AS n FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE r.status = 1 AND ${own}`, [id]),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM product_list p WHERE p.status = 1 AND p.delete_flag = 0 AND ${own}`, [id]),
    sinceSql ? one<{ d: string | null }>(sinceSql, [id]) : Promise.resolve(null),
  ]);
  return { name, role, since: since?.d ?? null, rating: Number(r?.avg ?? 0), reviews: Number(r?.n ?? 0), products: Number(c?.n ?? 0) };
}

/** Days a buyer can return this seller's items (Seller Hub setting; Sky and entrepreneur products use the site setting). */
export async function returnWindowFor(role: SellerRole, id: number): Promise<number> {
  if (role === "vendor" || role === "retailer") {
    const r = await one<{ d: number }>("SELECT return_window_days AS d FROM seller_profiles WHERE seller_role = ? AND seller_id = ?", [role, id]);
    return r ? Number(r.d) : 7;
  }
  const n = Number((await getSettings())["return_window_days"]); // same value as the settings row (cached, dropped when Admin edits it)
  return Number.isFinite(n) && n >= 0 ? n : 7;
}
