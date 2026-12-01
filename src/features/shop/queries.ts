import "server-only";
import { exec, one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import { listProducts, type ProductCardData, type ProductDetail } from "@/features/catalog/queries";

// Extra read/write SQL for the Shop pages (listing, product page, reviews, wishlist).

export type RatingSummary = { avg: number; count: number; buckets: Record<1 | 2 | 3 | 4 | 5, number> };

export async function ratingSummary(productId: number): Promise<RatingSummary> {
  const rows = await query<{ star: number; n: number }>(
    "SELECT ROUND(rating) AS star, COUNT(*) AS n FROM product_reviews WHERE product_id = ? AND status = 1 GROUP BY ROUND(rating)",
    [productId],
  );
  const buckets: RatingSummary["buckets"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const r of rows) {
    const s = Math.min(5, Math.max(1, Number(r.star))) as 1 | 2 | 3 | 4 | 5;
    buckets[s] += Number(r.n);
    total += Number(r.n);
    sum += s * Number(r.n);
  }
  return { avg: total ? sum / total : 0, count: total, buckets };
}

export async function relatedProducts(p: Pick<ProductDetail, "id" | "category_id" | "eb_vendor_id">, limit = 12): Promise<ProductCardData[]> {
  const sameCat = p.category_id ? await listProducts({ categoryId: p.category_id, limit: limit + 1, sort: "rating" }) : [];
  let list = sameCat.filter((x) => x.id !== p.id);
  if (list.length < limit) {
    const extra = await listProducts({ flag: "trending", limit: limit * 2 });
    for (const x of extra) if (x.id !== p.id && !list.some((y) => y.id === x.id)) list.push(x);
  }
  list = list.slice(0, limit);
  return list;
}

export async function moreFromSeller(ebVendorId: number, excludeId: number, limit = 6): Promise<ProductCardData[]> {
  return (await listProducts({ ebVendorId, limit: limit + 1 })).filter((x) => x.id !== excludeId).slice(0, limit);
}

export async function productsByIds(ids: number[]): Promise<ProductCardData[]> {
  const clean = ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
  if (!clean.length) return [];
  const rows = await query<ProductCardData>(
    `SELECT p.id, p.name, p.headline, p.price, p.reg_price, p.image_path, p.rating, p.total_views, p.stock,
            p.category_id, c.name AS category_name, p.eb_vendor_id,
            COALESCE(e.business_name, 'Sky Brand Official') AS seller_name,
            (SELECT w.subdomain FROM user_websites w WHERE w.user_id = p.eb_vendor_id AND w.is_published = 1 ORDER BY w.id LIMIT 1) AS seller_slug,
            p.is_trending, p.is_featured, p.is_spotlight, p.delivery_free, p.tags, p.pack_name,
            (SELECT COUNT(*) FROM product_reviews r WHERE r.product_id = p.id AND r.status = 1) AS review_count
     FROM product_list p
     LEFT JOIN category_list c ON c.id = p.category_id
     LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
     WHERE p.id IN (?) AND p.status = 1 AND p.delete_flag = 0`,
    [clean],
  );
  return clean
    .map((id) => rows.find((p) => p.id === id))
    .filter((p): p is ProductCardData => Boolean(p))
    .map((p) => ({ ...p, image_path: resolveImage(p.image_path) }));
}

export async function hasPurchased(clientId: number, productId: number): Promise<boolean> {
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM order_items i JOIN order_list o ON o.id = i.order_id
     WHERE o.client_id = ? AND i.product_id = ? AND o.status NOT IN (5)`,
    [clientId, productId],
  );
  return Number(r?.n ?? 0) > 0;
}

export async function hasReviewed(clientId: number, productId: number): Promise<boolean> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM product_reviews WHERE user_id = ? AND product_id = ?", [clientId, productId]);
  return Number(r?.n ?? 0) > 0;
}

export async function recordView(productId: number) {
  await exec("UPDATE product_list SET total_views = total_views + 1, today_views = today_views + 1 WHERE id = ?", [productId]);
}

/** How many products are on sale and the deepest discount — for the deals hero. */
export async function dealStats(): Promise<{ count: number; maxOff: number }> {
  const r = await one<{ n: number; mx: number | null }>(
    `SELECT COUNT(*) AS n,
            MAX(ROUND((CAST(reg_price AS DECIMAL(12,2)) - CAST(price AS DECIMAL(12,2))) / NULLIF(CAST(reg_price AS DECIMAL(12,2)),0) * 100)) AS mx
     FROM product_list WHERE status = 1 AND delete_flag = 0 AND CAST(reg_price AS DECIMAL(12,2)) > CAST(price AS DECIMAL(12,2))`,
  );
  return { count: Number(r?.n ?? 0), maxOff: Number(r?.mx ?? 0) };
}
