import "server-only";
import { one, query } from "@/lib/db";
import { sellerProductFilter, type Seller } from "../identity";
import type { RateRow, RegionRow } from "../regions";

type S = Pick<Seller, "role" | "id">;

export type SellerProduct = {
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
  warranty: string | null;
  tax: string;
  delivery_free: number;
  date_created: string;
  sold: number;
  revenue: number;
  regions: number;
};

function base(s: S) {
  const f = sellerProductFilter(s);
  return {
    sql: `SELECT p.id, p.name, p.headline, p.category_id, c.name AS category_name, p.price, p.reg_price, p.cost_price, p.stock, p.image_path,
            p.status, p.total_views, p.sku, p.pack_name, p.pack_info, p.tags, p.description, p.warranty, p.tax, p.delivery_free, p.date_created,
            (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN order_list o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status NOT IN (5,6)) AS sold,
            (SELECT COALESCE(SUM(oi.total), 0) FROM order_items oi JOIN order_list o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status NOT IN (5,6)) AS revenue,
            (SELECT COUNT(*) FROM seller_product_regions r WHERE r.product_id = p.id) AS regions
          FROM product_list p LEFT JOIN category_list c ON c.id = p.category_id
          WHERE ${f.sql} AND p.delete_flag = 0`,
    params: f.params as unknown[],
  };
}

export async function listProducts(s: S, opts: { q?: string; filter?: string; threshold?: number } = {}): Promise<SellerProduct[]> {
  const b = base(s);
  let sql = b.sql;
  const params = [...b.params];
  if (opts.q) (sql += " AND (p.name LIKE ? OR p.sku LIKE ? OR p.tags LIKE ?)"), params.push(`%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`);
  if (opts.filter === "live") sql += " AND p.status = 1";
  if (opts.filter === "hidden") sql += " AND p.status = 0";
  if (opts.filter === "low") (sql += " AND CAST(p.stock AS SIGNED) < ?"), params.push(opts.threshold ?? 10);
  if (opts.filter === "out") sql += " AND CAST(p.stock AS SIGNED) <= 0";
  return query<SellerProduct>(`${sql} ORDER BY p.status DESC, p.date_created DESC, p.id DESC`, params);
}

export async function productCounts(s: S, threshold = 10) {
  const f = sellerProductFilter(s);
  const r = await one<{ all: number; live: number; hidden: number; low: number; out_n: number }>(
    `SELECT COUNT(*) AS \`all\`, COALESCE(SUM(p.status = 1), 0) AS live, COALESCE(SUM(p.status = 0), 0) AS hidden,
            COALESCE(SUM(CAST(p.stock AS SIGNED) < ?), 0) AS low, COALESCE(SUM(CAST(p.stock AS SIGNED) <= 0), 0) AS out_n
     FROM product_list p WHERE ${f.sql} AND p.delete_flag = 0`,
    [threshold, ...f.params],
  );
  return { all: Number(r?.all ?? 0), live: Number(r?.live ?? 0), hidden: Number(r?.hidden ?? 0), low: Number(r?.low ?? 0), out: Number(r?.out_n ?? 0) };
}

/** Where the product sells (sky_product_channels). NULL = derived default (retail, or b2b by tags). */
export type ProductChannel = { channel: "retail" | "b2b" | "mlm_special"; moq: number | null; mlm_kind: string | null; mlm_commission: string | null; mlm_direct_bonus: string | null; approved: number };

export async function getProduct(s: S, id: number) {
  const b = base(s);
  const p = await one<SellerProduct>(`${b.sql} AND p.id = ?`, [...b.params, id]);
  if (!p) return null;
  const [images, regions, rates, channel] = await Promise.all([
    query<{ id: number; image_url: string }>("SELECT id, image_url FROM product_image WHERE product_id = ? ORDER BY image_order, id", [String(id)]),
    productRegions(s, id),
    productRates(s, id),
    one<ProductChannel>("SELECT channel, moq, mlm_kind, mlm_commission, mlm_direct_bonus, approved FROM sky_product_channels WHERE product_id = ?", [id]),
  ]);
  return { ...p, images, regions, rates, channel };
}

/** Region rows for one product (or the store-wide default when productId is null). */
export async function productRegions(s: S, productId: number | null): Promise<RegionRow[]> {
  return query<RegionRow>(
    `SELECT state, city FROM seller_product_regions WHERE seller_role = ? AND seller_id = ? AND ${productId === null ? "product_id IS NULL" : "product_id = ?"} ORDER BY state, city`,
    productId === null ? [s.role, s.id] : [s.role, s.id, productId],
  );
}

/** Courier-rate rows for one product (or store-wide when productId is null). */
export async function productRates(s: S, productId: number | null): Promise<(RateRow & { id: number })[]> {
  const rows = await query<{ id: number; state: string | null; city: string | null; charge: number; free_over: number | null; eta_days: number | null }>(
    `SELECT id, state, city, charge, free_over, eta_days FROM seller_shipping_rates
     WHERE seller_role = ? AND seller_id = ? AND ${productId === null ? "product_id IS NULL" : "product_id = ?"}
     ORDER BY (city IS NULL AND state IS NULL) DESC, state, city`,
    productId === null ? [s.role, s.id] : [s.role, s.id, productId],
  );
  return rows.map((r) => ({ id: r.id, state: r.state ?? "", city: r.city ?? "", charge: Number(r.charge), free_over: r.free_over === null ? null : Number(r.free_over), eta_days: r.eta_days }));
}

export type CategoryOption = { id: number; name: string };
export async function marketplaceCategories(): Promise<CategoryOption[]> {
  return query<CategoryOption>("SELECT id, name FROM category_list WHERE delete_flag = 0 AND status = 1 AND eb_vendor_id IS NULL ORDER BY sort_order, name");
}

export const TAX_RATES = ["0", "5", "12", "18", "28"];
