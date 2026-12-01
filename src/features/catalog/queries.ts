import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";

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
};

export type ProductFilters = {
  categoryId?: number;
  ebVendorId?: number;
  search?: string;
  flag?: "trending" | "featured" | "spotlight" | "deals";
  b2b?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: "popular" | "new" | "price_asc" | "price_desc" | "discount" | "rating";
  limit?: number;
  offset?: number;
  includeHidden?: boolean; // Engine/Admin: include status=0 products
};

const PRICE = "CAST(p.price AS DECIMAL(12,2))";
const REG = "CAST(p.reg_price AS DECIMAL(12,2))";

const SELECT_CARD = `
  SELECT p.id, p.name, p.headline, p.price, p.reg_price, p.image_path, p.rating, p.total_views, p.stock,
         p.category_id, c.name AS category_name, p.eb_vendor_id,
         COALESCE(e.business_name, 'Sky Brand Official') AS seller_name,
         (SELECT w.subdomain FROM user_websites w WHERE w.user_id = p.eb_vendor_id AND w.is_published = 1 ORDER BY w.id LIMIT 1) AS seller_slug,
         p.is_trending, p.is_featured, p.is_spotlight, p.delivery_free, p.tags, p.pack_name,
         (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 1) AS review_count
  FROM product_list p
  LEFT JOIN category_list c ON c.id = p.category_id
  LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id`;

function where(f: ProductFilters): { sql: string; params: unknown[] } {
  const w: string[] = ["p.delete_flag = 0"];
  const params: unknown[] = [];
  if (!f.includeHidden) w.push("p.status = 1", "(e.id IS NULL OR e.is_active = 1)");
  if (f.categoryId) (w.push("p.category_id = ?"), params.push(f.categoryId));
  if (f.ebVendorId) (w.push("p.eb_vendor_id = ?"), params.push(f.ebVendorId));
  if (f.search) {
    w.push("(p.name LIKE ? OR p.tags LIKE ? OR p.headline LIKE ? OR c.name LIKE ? OR e.business_name LIKE ?)");
    const s = `%${f.search}%`;
    params.push(s, s, s, s, s);
  }
  if (f.flag === "trending") w.push("p.is_trending = 1");
  if (f.flag === "featured") w.push("p.is_featured = 1");
  if (f.flag === "spotlight") w.push("p.is_spotlight = 1");
  if (f.flag === "deals") w.push(`${REG} > ${PRICE}`);
  if (f.b2b) w.push("(p.tags LIKE '%wholesale%' OR p.tags LIKE '%b2b%' OR p.tags LIKE '%private label%')");
  if (f.minPrice) (w.push(`${PRICE} >= ?`), params.push(f.minPrice));
  if (f.maxPrice) (w.push(`${PRICE} <= ?`), params.push(f.maxPrice));
  return { sql: `WHERE ${w.join(" AND ")}`, params };
}

const ORDER: Record<NonNullable<ProductFilters["sort"]>, string> = {
  popular: "p.total_views DESC",
  new: "p.date_created DESC",
  price_asc: `${PRICE} ASC`,
  price_desc: `${PRICE} DESC`,
  discount: `(${REG} - ${PRICE}) / NULLIF(${REG}, 0) DESC`,
  rating: "CAST(p.rating AS DECIMAL(3,1)) DESC, p.total_views DESC",
};

export async function listProducts(f: ProductFilters = {}): Promise<ProductCardData[]> {
  const { sql, params } = where(f);
  const order = ORDER[f.sort ?? (f.flag === "deals" ? "discount" : "popular")];
  const rows = await query<ProductCardData>(`${SELECT_CARD} ${sql} ORDER BY ${order}, p.id DESC LIMIT ? OFFSET ?`, [
    ...params,
    f.limit ?? 24,
    f.offset ?? 0,
  ]);
  return rows.map(fixImage);
}

export async function countProducts(f: ProductFilters = {}): Promise<number> {
  const { sql, params } = where(f);
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM product_list p LEFT JOIN category_list c ON c.id = p.category_id LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id ${sql}`,
    params,
  );
  return Number(r?.n ?? 0);
}

export type ProductDetail = ProductCardData & {
  description: string;
  sku: string;
  pack_info: string;
  warranty: string;
  tax: string;
  date_created: string;
  images: string[];
  seller_city: string | null;
  seller_logo: string | null;
};

export async function getProduct(id: number): Promise<ProductDetail | null> {
  const p = await one<ProductCardData & Omit<ProductDetail, "images">>(
    `SELECT x.*, pl.description, pl.sku, pl.pack_info, pl.warranty, pl.tax, pl.date_created, e2.business_city AS seller_city, e2.profile_image AS seller_logo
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
}

export type Review = { id: number; name: string; rating: number; title: string | null; review: string; verified_purchase: number; created_at: string };
export async function getReviews(productId: number, limit = 10): Promise<Review[]> {
  return query<Review>(
    "SELECT id, name, rating, title, review, verified_purchase, created_at FROM product_reviews WHERE product_id = ? AND status = 1 ORDER BY created_at DESC LIMIT ?",
    [productId, limit],
  );
}

export type Category = { id: number; name: string; description: string; image: string | null; product_count: number };

/** Marketplace categories (not an entrepreneur's private ones). */
export const listCategories = cache(async (): Promise<Category[]> => {
  const rows = await query<Category>(
    `SELECT c.id, c.name, c.description, c.image,
            (SELECT COUNT(*) FROM product_list p WHERE p.category_id = c.id AND p.status = 1 AND p.delete_flag = 0) AS product_count
     FROM category_list c
     WHERE c.status = 1 AND c.delete_flag = 0 AND c.eb_vendor_id IS NULL
     ORDER BY c.sort_order, c.name`,
  );
  return rows.map((c) => ({ ...c, image: resolveImage(c.image) }));
});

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
export async function getBanners(zone: Banner["zone"]): Promise<Banner[]> {
  const rows = await query<Banner>(
    "SELECT id, zone, image_path, eyebrow, title, subtitle, price, old_price, link FROM banners WHERE zone = ? AND status = 1 ORDER BY sort_order, id",
    [zone],
  );
  return rows.map(fixImage);
}

export type Feature = { id: number; icon: string; title: string; subtitle: string | null };
export async function getHomeFeatures(): Promise<Feature[]> {
  return query<Feature>("SELECT id, icon, title, subtitle FROM homepage_features WHERE status = 1 ORDER BY sort_order, id");
}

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
/** Live entrepreneur storefronts — used by "businesses like yours" feeds. */
export async function listStorefronts(limit = 8): Promise<StorefrontCard[]> {
  return query<StorefrontCard>(
    `SELECT e.id AS user_id, e.business_name, e.business_city, e.business_category, e.profile_image, w.subdomain, w.title, w.settings,
            (SELECT COUNT(*) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.status = 1) AS product_count,
            (SELECT COUNT(*) FROM order_list o WHERE o.source_user_id = e.id) AS order_count
     FROM eb_vendor_list e
     JOIN user_websites w ON w.user_id = e.id AND w.is_published = 1
     WHERE e.is_active = 1
     ORDER BY e.is_featured DESC, order_count DESC
     LIMIT ?`,
    [limit],
  );
}

export type BusinessModule = { id: number; module_key: string; name: string; description: string | null; category: string | null; tags: string | null; is_featured: number };
export const listBusinessModules = cache(async (): Promise<BusinessModule[]> => {
  return query<BusinessModule>(
    "SELECT id, module_key, name, description, category, tags, is_featured FROM business_modules WHERE is_active = 1 ORDER BY display_order, id",
  );
});
