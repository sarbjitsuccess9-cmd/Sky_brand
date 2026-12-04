import "server-only";
import { query, one } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { OWNER_COLUMN, parseCategoryIds, saleIsLive, type Sale, type SaleEntry, type SaleOwner } from "./types";

// Upcoming sales (sky_sales) and the products opted in (sky_sale_entries). Docs: docs/modules/setup-gateways-sales.md

/** Published sales that haven't finished, soonest first. */
export async function listOpenSales(): Promise<Sale[]> {
  return query<Sale>("SELECT * FROM sky_sales WHERE status = 'published' AND ends_at >= NOW() ORDER BY starts_at");
}

export async function getSale(id: number): Promise<Sale | null> {
  return one<Sale>("SELECT * FROM sky_sales WHERE id = ?", [id]);
}

export async function adminListSales(): Promise<(Sale & { entries: number; pending: number; approved: number })[]> {
  return query(
    `SELECT s.*, COUNT(e.id) AS entries, COALESCE(SUM(e.status = 'pending'), 0) AS pending, COALESCE(SUM(e.status = 'approved'), 0) AS approved
     FROM sky_sales s LEFT JOIN sky_sale_entries e ON e.sale_id = s.id GROUP BY s.id ORDER BY s.starts_at DESC`,
  );
}

export type AdminEntry = SaleEntry & { owner_role: string; owner_id: number; owner_name: string };
export async function adminEntries(saleId: number): Promise<AdminEntry[]> {
  return query<AdminEntry>(
    `SELECT e.id, e.sale_id, e.product_id, e.sale_price, e.status, e.note, e.owner_role, e.owner_id, p.name AS product_name, p.image_path, p.price,
       CASE e.owner_role WHEN 'entrepreneur' THEN (SELECT business_name FROM eb_vendor_list WHERE id = e.owner_id)
                         WHEN 'vendor' THEN (SELECT shop_name FROM vendor_list WHERE id = e.owner_id)
                         ELSE (SELECT company_name FROM b_vendor_list WHERE id = e.owner_id) END AS owner_name
     FROM sky_sale_entries e JOIN product_list p ON p.id = e.product_id WHERE e.sale_id = ? ORDER BY e.status = 'pending' DESC, e.id DESC`,
    [saleId],
  );
}

/** This owner's entries across sales (always filtered by owner). */
export async function ownerEntries(owner: SaleOwner): Promise<SaleEntry[]> {
  return query<SaleEntry>(
    `SELECT e.id, e.sale_id, e.product_id, e.sale_price, e.status, e.note, p.name AS product_name, p.image_path, p.price
     FROM sky_sale_entries e JOIN product_list p ON p.id = e.product_id
     WHERE e.owner_role = ? AND e.owner_id = ? ORDER BY e.id DESC`,
    [owner.role, owner.id],
  );
}

export type EligibleProduct = { id: number; name: string; price: string; image_path: string | null; category_id: number | null };
/** Products this owner could still add to the sale (their own, active, in the sale's categories). */
export async function eligibleProducts(owner: SaleOwner, sale: Sale): Promise<EligibleProduct[]> {
  const cats = parseCategoryIds(sale.category_ids);
  const col = OWNER_COLUMN[owner.role];
  return query<EligibleProduct>(
    `SELECT p.id, p.name, p.price, p.image_path, p.category_id FROM product_list p
     WHERE p.${col} = ? AND p.delete_flag = 0 AND p.status = 1
       AND p.id NOT IN (SELECT product_id FROM sky_sale_entries WHERE sale_id = ? AND status <> 'rejected')
       ${cats.length ? `AND p.category_id IN (${cats.map(() => "?").join(",")})` : ""}
     ORDER BY p.id DESC LIMIT 60`,
    [owner.id, sale.id, ...cats],
  );
}

export async function categoryNames(ids: number[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await query<{ name: string }>(`SELECT name FROM category_list WHERE id IN (${ids.map(() => "?").join(",")}) ORDER BY name`, ids);
  return rows.map((r) => r.name);
}

export type SaleBadgeInfo = { saleId: number; saleName: string; slug: string; startsAt: string; endsAt: string; salePrice: number; live: boolean };

/**
 * "In upcoming sale" helper for the shop. One query for a whole page of products:
 *   const badges = await saleBadgesFor(products.map((p) => p.id));
 *   badges[p.id] → { saleName, startsAt, salePrice, live } | undefined   (render with <SaleBadge info={…} />)
 * Only approved entries in published, not-yet-ended sales count. The nearest sale wins.
 */
export async function saleBadgesFor(productIds: number[]): Promise<Record<number, SaleBadgeInfo>> {
  const ids = [...new Set(productIds.filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return {};
  const rows = await query<{ product_id: number; sale_price: string; id: number; name: string; slug: string; starts_at: string; ends_at: string }>(
    `SELECT e.product_id, e.sale_price, s.id, s.name, s.slug, s.starts_at, s.ends_at
     FROM sky_sale_entries e JOIN sky_sales s ON s.id = e.sale_id
     WHERE e.status = 'approved' AND s.status = 'published' AND s.ends_at >= NOW() AND e.product_id IN (${ids.map(() => "?").join(",")})
     ORDER BY s.starts_at DESC`,
    ids,
  );
  const out: Record<number, SaleBadgeInfo> = {};
  for (const r of rows) {
    out[r.product_id] = { saleId: r.id, saleName: r.name, slug: r.slug, startsAt: r.starts_at, endsAt: r.ends_at, salePrice: toNumber(r.sale_price), live: saleIsLive(r) };
  }
  return out;
}

export type ShowcaseProduct = { id: number; name: string; image_path: string; price: string; reg_price: string; sale_price: string };
/** Public /sales page: each open sale with its approved products. */
export async function saleShowcase(): Promise<{ sale: Sale; products: ShowcaseProduct[] }[]> {
  const sales = await listOpenSales();
  const out: { sale: Sale; products: ShowcaseProduct[] }[] = [];
  for (const sale of sales) {
    const products = await query<ShowcaseProduct>(
      `SELECT p.id, p.name, p.image_path, p.price, p.reg_price, e.sale_price FROM sky_sale_entries e JOIN product_list p ON p.id = e.product_id
       WHERE e.sale_id = ? AND e.status = 'approved' AND p.delete_flag = 0 AND p.status = 1 ORDER BY e.id DESC LIMIT 24`,
      [sale.id],
    );
    out.push({ sale, products });
  }
  return out;
}
