import "server-only";
import { one, query } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { parseFeatures } from "@/lib/format";
import { listProducts, type ProductCardData } from "@/features/catalog/queries";

// Read-side SQL for the marketing pages (/, /you, /partner). Tables: subscription_plans, settings, eb_vendor_list,
// order_list, order_items, product_list, business_modules.

export type Plan = {
  id: number;
  plan_id: "starter" | "growth" | "accelerator" | "enterprise";
  plan_name: string;
  plan_duration_months: number;
  plan_price: number;
  features: string[];
};

export async function getPlans(): Promise<Plan[]> {
  const rows = await query<Omit<Plan, "features"> & { plan_features: string | null }>(
    `SELECT id, plan_id, plan_name, plan_duration_months, plan_price, plan_features
     FROM subscription_plans WHERE plan_type = 'eb_vendor' AND is_active = 1
     ORDER BY FIELD(plan_id, 'starter', 'growth', 'accelerator', 'enterprise'), plan_price`,
  );
  const seen = new Set<string>();
  return rows
    .filter((r) => (seen.has(r.plan_id) ? false : (seen.add(r.plan_id), true)))
    .map(({ plan_features, ...r }) => ({ ...r, features: parseFeatures(plan_features) }));
}

/** Headline numbers for the stats band. Marketing figures come from `settings` (editable in Admin → Settings). */
export async function getPlatformStats() {
  const s = await getSettings();
  const live = await one<{ products: number; stores: number; modules: number; categories: number }>(
    `SELECT (SELECT COUNT(*) FROM product_list WHERE status = 1 AND delete_flag = 0) AS products,
            (SELECT COUNT(*) FROM user_websites WHERE is_published = 1) AS stores,
            (SELECT COUNT(*) FROM business_modules WHERE is_active = 1) AS modules,
            (SELECT COUNT(*) FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL) AS categories`,
  );
  const n = (k: string, fallback: number) => {
    const v = Number(s[k]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    customers: n("stat_customers", 1000000),
    partners: n("stat_partners", 10000),
    categories: n("stat_categories", 500),
    countries: n("stat_countries", 50),
    businessTypes: Number(live?.modules ?? 0),
    liveStores: Number(live?.stores ?? 0),
    liveProducts: Number(live?.products ?? 0),
  };
}

export type Advisor = { id: number; name: string; specialization: string | null };
export async function getAdvisors(limit = 3): Promise<Advisor[]> {
  return query<Advisor>("SELECT id, name, specialization FROM operations_advisors WHERE is_active = 1 ORDER BY id LIMIT ?", [limit]);
}

/** Products by id, keeping the given order (hand-picked editorial blocks). */
export async function productsByIds(ids: number[]): Promise<ProductCardData[]> {
  if (!ids.length) return [];
  const all = await listProducts({ limit: 200 });
  return ids.map((id) => all.find((p) => p.id === id)).filter((p): p is ProductCardData => Boolean(p));
}

/** Biggest-discount physical product (skips bookings and services) for "Deal of the day". */
export function pickDealOfDay(deals: ProductCardData[]): ProductCardData | null {
  const skip = /booking|service|site visit|registration|filing|hosting/i;
  return deals.find((d) => !skip.test(`${d.name} ${d.tags} ${d.pack_name}`)) ?? deals[0] ?? null;
}

/** Real numbers from one demo store for the Stage ↔ Engine preview on /you. */
export async function getStorePreviewStats(ebVendorId: number) {
  const r = await one<{ revenue: number; orders: number; customers: number; products: number }>(
    `SELECT COALESCE(SUM(oi.total), 0) AS revenue,
            COUNT(DISTINCT o.id) AS orders,
            COUNT(DISTINCT o.client_id) AS customers,
            (SELECT COUNT(*) FROM product_list WHERE eb_vendor_id = ? AND status = 1 AND delete_flag = 0) AS products
     FROM order_items oi
     JOIN product_list p ON p.id = oi.product_id
     JOIN order_list o ON o.id = oi.order_id
     WHERE p.eb_vendor_id = ? AND o.status <> 5 AND o.date_created >= NOW() - INTERVAL 30 DAY`,
    [ebVendorId, ebVendorId],
  );
  const recent = await query<{ code: string; customer_name: string; total: number; status: number; date_created: string }>(
    `SELECT o.code, o.customer_name, SUM(oi.total) AS total, o.status, o.date_created
     FROM order_items oi
     JOIN product_list p ON p.id = oi.product_id
     JOIN order_list o ON o.id = oi.order_id
     WHERE p.eb_vendor_id = ?
     GROUP BY o.id ORDER BY o.date_created DESC LIMIT 4`,
    [ebVendorId],
  );
  const daily = await query<{ d: string; revenue: number }>(
    `SELECT DATE(o.date_created) AS d, SUM(oi.total) AS revenue
     FROM order_items oi
     JOIN product_list p ON p.id = oi.product_id
     JOIN order_list o ON o.id = oi.order_id
     WHERE p.eb_vendor_id = ? AND o.status <> 5 AND o.date_created >= NOW() - INTERVAL 14 DAY
     GROUP BY DATE(o.date_created) ORDER BY d`,
    [ebVendorId],
  );
  return {
    revenue: Number(r?.revenue ?? 0),
    orders: Number(r?.orders ?? 0),
    customers: Number(r?.customers ?? 0),
    products: Number(r?.products ?? 0),
    recent,
    daily: daily.map((x) => Number(x.revenue)),
  };
}
