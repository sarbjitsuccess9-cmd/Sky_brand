import "server-only";
import { one, query } from "@/lib/db";

export type MyProduct = {
  id: number;
  name: string;
  headline: string | null;
  category_id: number | null;
  category_name: string | null;
  price: string;
  reg_price: string;
  cost_price: number | null;
  stock: string;
  image_path: string;
  status: number;
  total_views: number;
  sku: string;
  pack_name: string;
  pack_info: string;
  tags: string;
  description: string;
  warranty: string;
  tax: string;
  sold: number;
  date_created: string;
};

const BASE = `
  SELECT p.id, p.name, p.headline, p.category_id, c.name AS category_name, p.price, p.reg_price, p.cost_price, p.stock, p.image_path,
         p.status, p.total_views, p.sku, p.pack_name, p.pack_info, p.tags, p.description, p.warranty, p.tax, p.date_created,
         (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN order_list o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status NOT IN (5,6)) AS sold
  FROM product_list p LEFT JOIN category_list c ON c.id = p.category_id`;

export async function listMyProducts(uid: number, f: { q?: string; filter?: string } = {}): Promise<MyProduct[]> {
  const w = ["p.eb_vendor_id = ?", "p.delete_flag = 0"];
  const params: unknown[] = [uid];
  if (f.q) (w.push("(p.name LIKE ? OR p.sku LIKE ? OR p.tags LIKE ?)"), params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`));
  if (f.filter === "live") w.push("p.status = 1");
  if (f.filter === "hidden") w.push("p.status = 0");
  if (f.filter === "low") w.push("CAST(p.stock AS SIGNED) < 10");
  return query<MyProduct>(`${BASE} WHERE ${w.join(" AND ")} ORDER BY p.status DESC, p.date_created DESC`, params);
}

export async function productCounts(uid: number) {
  const r = await one<{ all: number; live: number; hidden: number; low: number }>(
    `SELECT COUNT(*) AS \`all\`, SUM(status = 1) AS live, SUM(status = 0) AS hidden, SUM(CAST(stock AS SIGNED) < 10) AS low
     FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0`,
    [uid],
  );
  return { all: Number(r?.all ?? 0), live: Number(r?.live ?? 0), hidden: Number(r?.hidden ?? 0), low: Number(r?.low ?? 0) };
}

export async function getMyProduct(uid: number, id: number) {
  const p = await one<MyProduct>(`${BASE} WHERE p.id = ? AND p.eb_vendor_id = ? AND p.delete_flag = 0`, [id, uid]);
  if (!p) return null;
  const [images, ch] = await Promise.all([
    query<{ id: number; image_url: string }>("SELECT id, image_url FROM product_image WHERE product_id = ? ORDER BY image_order, id", [String(id)]),
    one<{ channel: string; moq: number | null }>("SELECT channel, moq FROM sky_product_channels WHERE product_id = ?", [id]),
  ]);
  // Where it sells (sky_product_channels): retail, or b2b with an MOQ. No row = retail.
  return { ...p, images, channel: ch?.channel === "b2b" ? ("b2b" as const) : ("retail" as const), moq: ch?.moq ?? null };
}

export const TAX_RATES = ["0", "5", "12", "18", "28"];
