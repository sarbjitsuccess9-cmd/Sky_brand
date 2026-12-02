import "server-only";
import { exec, one, query } from "@/lib/db";
import { resolveImage } from "@/lib/media";
import { sellerProductFilter, type Seller } from "../identity";

// Small product lookups shared by the ads, leads and design studio modules.

export type ProductOption = { id: number; name: string; image: string; price: string };

/** The seller's live products for pickers (newest first). */
export async function myProductOptions(seller: Pick<Seller, "role" | "id">, limit = 200): Promise<ProductOption[]> {
  const f = sellerProductFilter(seller);
  const rows = await query<{ id: number; name: string; image_path: string | null; price: string | null }>(
    `SELECT p.id, p.name, p.image_path, p.price FROM product_list p
     WHERE ${f.sql} AND p.delete_flag = 0 ORDER BY p.id DESC LIMIT ?`,
    [...f.params, limit],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, image: resolveImage(r.image_path), price: String(r.price ?? "") }));
}

/** True when the product belongs to this seller. */
export async function ownsProduct(seller: Pick<Seller, "role" | "id">, productId: number): Promise<boolean> {
  if (!Number.isInteger(productId) || productId <= 0) return false;
  const f = sellerProductFilter(seller);
  const r = await one<{ id: number }>(`SELECT p.id FROM product_list p WHERE p.id = ? AND ${f.sql} AND p.delete_flag = 0`, [productId, ...f.params]);
  return Boolean(r);
}

/** Drop a line into the Seller Hub notification feed (bell + ticker). */
export async function notifySeller(seller: Pick<Seller, "role" | "id">, kind: string, title: string, body: string | null, link: string | null) {
  await exec("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, ?, ?, ?, ?)", [
    seller.role,
    seller.id,
    kind,
    title.slice(0, 200),
    body,
    link,
  ]);
}
