import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { sellerProductFilter, type Seller } from "./identity";

// Seller Hub reads: overview, orders, customers, analytics.
// "My orders" = orders that contain at least one of the seller's products (order_items → product_list).
// Every function takes the Seller from getSeller() and filters by it.

type S = Pick<Seller, "role" | "id">;

export type SellerProfile = {
  store_tagline: string | null;
  logo: string | null;
  banner: string | null;
  default_courier_charge: number;
  free_shipping_over: number | null;
  default_eta_days: number;
  low_stock_threshold: number;
  return_window_days: number;
};

const DEFAULT_PROFILE: SellerProfile = {
  store_tagline: null,
  logo: null,
  banner: null,
  default_courier_charge: 60,
  free_shipping_over: 999,
  default_eta_days: 5,
  low_stock_threshold: 10,
  return_window_days: 7,
};

// The Seller layout, the page and shellCounts all read the profile in one request: one query per request (keyed by role + id).
const profileOf = cache(async (role: string, id: number): Promise<SellerProfile> => {
  const r = await one<SellerProfile>(
    `SELECT store_tagline, logo, banner, default_courier_charge, free_shipping_over, default_eta_days, low_stock_threshold, return_window_days
     FROM seller_profiles WHERE seller_role = ? AND seller_id = ?`,
    [role, id],
  );
  return r ? { ...r, default_courier_charge: Number(r.default_courier_charge), free_shipping_over: r.free_shipping_over === null ? null : Number(r.free_shipping_over) } : DEFAULT_PROFILE;
});
export async function getProfile(s: S): Promise<SellerProfile> {
  return profileOf(s.role, s.id);
}

/** Badge counts for the nav. */
export async function shellCounts(s: S) {
  return shellCountsOf(s.role, s.id);
}
const shellCountsOf = cache(async (role: S["role"], id: number) => {
  const s: S = { role, id };
  const f = sellerProductFilter(s);
  const threshold = (await getProfile(s)).low_stock_threshold;
  const [orders, stock, returns, reviews] = await Promise.all([
    one<{ n: number }>(
      `SELECT COUNT(DISTINCT o.id) AS n FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
       WHERE ${f.sql} AND o.status = 0`,
      f.params,
    ),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM product_list p WHERE ${f.sql} AND p.delete_flag = 0 AND CAST(p.stock AS SIGNED) < ?`, [...f.params, threshold]),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM seller_returns WHERE seller_role = ? AND seller_id = ? AND status = 'requested'", [s.role, s.id]),
    one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM product_reviews r JOIN product_list p ON p.id = r.product_id
       LEFT JOIN seller_review_replies x ON x.review_id = r.id
       WHERE ${f.sql} AND x.review_id IS NULL`,
      f.params,
    ),
  ]);
  return {
    pendingOrders: Number(orders?.n ?? 0),
    lowStock: Number(stock?.n ?? 0),
    openReturns: Number(returns?.n ?? 0),
    unreplied: Number(reviews?.n ?? 0),
  };
});

export async function unreadNotifications(s: S): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_notifications WHERE user_role = ? AND user_id = ? AND read_at IS NULL", [s.role, s.id]);
  return Number(r?.n ?? 0);
}

/* ---------------- Overview ---------------- */

export async function periodTotals(s: S, days = 30) {
  const f = sellerProductFilter(s);
  const r = await one<{ rev: number; orders: number; units: number; prev_rev: number; prev_orders: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN o.date_created >= NOW() - INTERVAL ? DAY THEN oi.total END), 0) AS rev,
       COUNT(DISTINCT CASE WHEN o.date_created >= NOW() - INTERVAL ? DAY THEN o.id END) AS orders,
       COALESCE(SUM(CASE WHEN o.date_created >= NOW() - INTERVAL ? DAY THEN oi.quantity END), 0) AS units,
       COALESCE(SUM(CASE WHEN o.date_created < NOW() - INTERVAL ? DAY AND o.date_created >= NOW() - INTERVAL ? DAY THEN oi.total END), 0) AS prev_rev,
       COUNT(DISTINCT CASE WHEN o.date_created < NOW() - INTERVAL ? DAY AND o.date_created >= NOW() - INTERVAL ? DAY THEN o.id END) AS prev_orders
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE ${f.sql} AND o.status NOT IN (5, 6)`,
    [days, days, days, days, days * 2, days, days * 2, ...f.params],
  );
  const pct = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : a > 0 ? 100 : 0);
  const rev = Number(r?.rev ?? 0);
  const orders = Number(r?.orders ?? 0);
  return {
    rev,
    orders,
    units: Number(r?.units ?? 0),
    aov: orders ? rev / orders : 0,
    revDelta: pct(rev, Number(r?.prev_rev ?? 0)),
    ordersDelta: pct(orders, Number(r?.prev_orders ?? 0)),
  };
}

export type DayPoint = { date: string; value: number; orders: number };

export async function revenueSeries(s: S, days = 30): Promise<DayPoint[]> {
  const f = sellerProductFilter(s);
  const rows = await query<{ d: string; rev: number; orders: number }>(
    `SELECT DATE_FORMAT(o.date_created, '%Y-%m-%d') AS d, SUM(oi.total) AS rev, COUNT(DISTINCT o.id) AS orders
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE ${f.sql} AND o.status NOT IN (5, 6) AND o.date_created >= CURDATE() - INTERVAL ? DAY
     GROUP BY d`,
    [...f.params, days - 1],
  );
  const map = new Map(rows.map((r) => [r.d, r]));
  const out: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    const r = map.get(key);
    out.push({ date: key, value: Number(r?.rev ?? 0), orders: Number(r?.orders ?? 0) });
  }
  return out;
}

export async function inventorySummary(s: S) {
  const f = sellerProductFilter(s);
  const threshold = (await getProfile(s)).low_stock_threshold;
  const r = await one<{ products: number; live: number; units: number; value: number; low: number; out_n: number }>(
    `SELECT COUNT(*) AS products, COALESCE(SUM(p.status = 1), 0) AS live,
            COALESCE(SUM(GREATEST(CAST(p.stock AS SIGNED), 0)), 0) AS units,
            COALESCE(SUM(GREATEST(CAST(p.stock AS SIGNED), 0) * COALESCE(p.cost_price, CAST(p.price AS DECIMAL(12,2)))), 0) AS value,
            COALESCE(SUM(CAST(p.stock AS SIGNED) > 0 AND CAST(p.stock AS SIGNED) < ?), 0) AS low,
            COALESCE(SUM(CAST(p.stock AS SIGNED) <= 0), 0) AS out_n
     FROM product_list p WHERE ${f.sql} AND p.delete_flag = 0`,
    [threshold, ...f.params],
  );
  return {
    products: Number(r?.products ?? 0),
    live: Number(r?.live ?? 0),
    units: Number(r?.units ?? 0),
    value: Number(r?.value ?? 0),
    low: Number(r?.low ?? 0),
    out: Number(r?.out_n ?? 0),
    threshold,
  };
}

export async function ratingSummary(s: S) {
  const f = sellerProductFilter(s);
  const r = await one<{ avg: number | null; n: number }>(
    `SELECT AVG(r.rating) AS avg, COUNT(*) AS n FROM product_reviews r JOIN product_list p ON p.id = r.product_id WHERE ${f.sql} AND r.status = 1`,
    f.params,
  );
  return { avg: r?.avg ? Number(r.avg) : 0, count: Number(r?.n ?? 0) };
}

export type ProductPerf = {
  id: number;
  name: string;
  image_path: string | null;
  price: string;
  stock: string;
  status: number;
  total_views: number;
  units: number;
  revenue: number;
};

/** Per-product revenue for the last `days` days (all live products, best sellers first). */
export async function productPerformance(s: S, days = 30, limit = 8): Promise<ProductPerf[]> {
  const f = sellerProductFilter(s);
  return query<ProductPerf>(
    `SELECT p.id, p.name, p.image_path, p.price, p.stock, p.status, p.total_views,
            COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.quantity END), 0) AS units,
            COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.total END), 0) AS revenue
     FROM product_list p
     LEFT JOIN order_items oi ON oi.product_id = p.id
     LEFT JOIN order_list o ON o.id = oi.order_id AND o.status NOT IN (5, 6) AND o.date_created >= NOW() - INTERVAL ? DAY
     WHERE ${f.sql} AND p.delete_flag = 0
     GROUP BY p.id
     ORDER BY revenue DESC, p.total_views DESC, p.id DESC
     LIMIT ?`,
    [days, ...f.params, limit],
  );
}

/* ---------------- Orders ---------------- */

export type SellerOrder = {
  id: number;
  code: string;
  customer_name: string | null;
  customer_email: string | null;
  status: number;
  payment_method: string | null;
  payment_status: string | null;
  date_created: string;
  my_total: number;
  my_items: number;
  first_item: string | null;
  image: string | null;
};

export async function listOrders(s: S, opts: { status?: number | null; q?: string; limit?: number; offset?: number } = {}): Promise<SellerOrder[]> {
  const f = sellerProductFilter(s);
  const f2 = sellerProductFilter(s, "p2");
  const where = [f.sql];
  const params: unknown[] = [...f2.params, ...f2.params, ...f.params];
  if (opts.status !== undefined && opts.status !== null) (where.push("o.status = ?"), params.push(opts.status));
  if (opts.q) {
    where.push("(o.code LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ? OR oi.product_name LIKE ?)");
    const q = `%${opts.q}%`;
    params.push(q, q, q, q);
  }
  params.push(opts.limit ?? 50, opts.offset ?? 0);
  return query<SellerOrder>(
    `SELECT o.id, o.code, o.customer_name, o.customer_email, o.status, o.payment_method, o.payment_status, o.date_created,
            SUM(oi.total) AS my_total, SUM(oi.quantity) AS my_items,
            (SELECT oi2.product_name FROM order_items oi2 JOIN product_list p2 ON p2.id = oi2.product_id WHERE oi2.order_id = o.id AND ${f2.sql} ORDER BY oi2.id LIMIT 1) AS first_item,
            (SELECT p2.image_path FROM order_items oi2 JOIN product_list p2 ON p2.id = oi2.product_id WHERE oi2.order_id = o.id AND ${f2.sql} ORDER BY oi2.id LIMIT 1) AS image
     FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
     WHERE ${where.join(" AND ")}
     GROUP BY o.id ORDER BY o.date_created DESC, o.id DESC LIMIT ? OFFSET ?`,
    params,
  );
}

export async function orderStatusCounts(s: S): Promise<Record<number, number>> {
  const f = sellerProductFilter(s);
  const rows = await query<{ status: number; n: number }>(
    `SELECT o.status, COUNT(DISTINCT o.id) AS n FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
     WHERE ${f.sql} GROUP BY o.status`,
    f.params,
  );
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}

export type SellerOrderDetail = {
  id: number;
  code: string;
  status: number;
  customer_name: string | null;
  customer_email: string | null;
  customer_mobile: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  delivery_address: string;
  payment_method: string | null;
  payment_status: string | null;
  tracking_id: string | null;
  total_amount: number;
  notes: string | null;
  date_created: string;
  items: { id: number; product_id: number; product_name: string; quantity: number; price: number; total: number; image_path: string | null; mine: number }[];
  log: { status: string; notes: string | null; date_created: string }[];
  returns: { id: number; product_name: string | null; status: string; refund_amount: number }[];
};

export async function getOrder(s: S, code: string): Promise<SellerOrderDetail | null> {
  const f = sellerProductFilter(s);
  const o = await one<Omit<SellerOrderDetail, "items" | "log" | "returns">>(
    `SELECT o.id, o.code, o.status, o.customer_name, o.customer_email, o.customer_mobile, o.recipient_name, o.recipient_phone,
            o.delivery_address, o.payment_method, o.payment_status, o.tracking_id, o.total_amount, o.notes, o.date_created
     FROM order_list o
     WHERE o.code = ? AND EXISTS (SELECT 1 FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = o.id AND ${f.sql})`,
    [code, ...f.params],
  );
  if (!o) return null;
  const [items, log, returns] = await Promise.all([
    query<SellerOrderDetail["items"][number]>(
      `SELECT oi.id, oi.product_id, oi.product_name, oi.quantity, oi.price, oi.total, p.image_path, IF(${f.sql}, 1, 0) AS mine
       FROM order_items oi LEFT JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = ? ORDER BY oi.id`,
      [...f.params, o.id],
    ),
    query<SellerOrderDetail["log"][number]>("SELECT status, notes, date_created FROM order_status_log WHERE order_id = ? ORDER BY date_created, id", [o.id]),
    query<SellerOrderDetail["returns"][number]>(
      "SELECT id, product_name, status, refund_amount FROM seller_returns WHERE order_id = ? AND seller_role = ? AND seller_id = ? ORDER BY id",
      [o.id, s.role, s.id],
    ),
  ]);
  return { ...o, items: items.map((i) => ({ ...i, mine: Number(i.mine) })), log, returns };
}

/* ---------------- Customers ---------------- */

export type SellerCustomer = {
  email: string;
  name: string | null;
  phone: string | null;
  orders: number;
  spent: number;
  last_order: string;
  first_order: string;
  last_address: string | null;
};

export async function listCustomers(s: S, q = "", limit = 200): Promise<SellerCustomer[]> {
  const f = sellerProductFilter(s);
  const params: unknown[] = [...f.params];
  let having = "";
  if (q) {
    having = "HAVING (email LIKE ? OR name LIKE ? OR phone LIKE ?)";
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  params.push(limit);
  return query<SellerCustomer>(
    `SELECT COALESCE(NULLIF(o.customer_email, ''), o.recipient_email, CONCAT('order:', o.code)) AS email,
            MAX(COALESCE(NULLIF(o.customer_name, ''), o.recipient_name)) AS name,
            MAX(COALESCE(NULLIF(o.customer_mobile, ''), o.recipient_phone)) AS phone,
            COUNT(DISTINCT o.id) AS orders,
            COALESCE(SUM(CASE WHEN o.status NOT IN (5, 6) THEN oi.total END), 0) AS spent,
            MAX(o.date_created) AS last_order, MIN(o.date_created) AS first_order,
            SUBSTRING_INDEX(GROUP_CONCAT(o.delivery_address ORDER BY o.date_created DESC SEPARATOR '§'), '§', 1) AS last_address
     FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
     WHERE ${f.sql}
     GROUP BY email ${having}
     ORDER BY spent DESC LIMIT ?`,
    params,
  );
}

/* ---------------- Analytics ---------------- */

export async function weekdaySales(s: S, days = 90) {
  const f = sellerProductFilter(s);
  const rows = await query<{ wd: number; rev: number }>(
    `SELECT WEEKDAY(o.date_created) AS wd, SUM(oi.total) AS rev
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE ${f.sql} AND o.status NOT IN (5, 6) AND o.date_created >= NOW() - INTERVAL ? DAY GROUP BY wd`,
    [...f.params, days],
  );
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return names.map((label, i) => ({ label, value: Number(rows.find((r) => Number(r.wd) === i)?.rev ?? 0) }));
}

export async function categorySplit(s: S, days = 90) {
  const f = sellerProductFilter(s);
  const rows = await query<{ label: string | null; value: number }>(
    `SELECT c.name AS label, SUM(oi.total) AS value
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     LEFT JOIN category_list c ON c.id = p.category_id
     WHERE ${f.sql} AND o.status NOT IN (5, 6) AND o.date_created >= NOW() - INTERVAL ? DAY
     GROUP BY c.id ORDER BY value DESC LIMIT 6`,
    [...f.params, days],
  );
  return rows.map((r) => ({ label: r.label ?? "Uncategorised", value: Number(r.value) }));
}

export async function paymentSplit(s: S, days = 90) {
  const f = sellerProductFilter(s);
  const rows = await query<{ label: string | null; value: number }>(
    `SELECT o.payment_method AS label, COUNT(DISTINCT o.id) AS value
     FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
     WHERE ${f.sql} AND o.date_created >= NOW() - INTERVAL ? DAY GROUP BY o.payment_method ORDER BY value DESC`,
    [...f.params, days],
  );
  const label = (m: string | null) => (m === "cod" ? "Cash on delivery" : m === "razorpay" || m === "online" ? "Paid online" : m ? m.toUpperCase() : "Other");
  return rows.map((r) => ({ label: label(r.label), value: Number(r.value) }));
}

export async function repeatCustomers(s: S) {
  const f = sellerProductFilter(s);
  const r = await one<{ customers: number; repeat_n: number }>(
    `SELECT COUNT(*) AS customers, COALESCE(SUM(n > 1), 0) AS repeat_n FROM (
       SELECT o.customer_email, COUNT(DISTINCT o.id) AS n FROM order_list o
       JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
       WHERE ${f.sql} AND o.customer_email IS NOT NULL AND o.customer_email <> '' GROUP BY o.customer_email) t`,
    f.params,
  );
  return { customers: Number(r?.customers ?? 0), repeat: Number(r?.repeat_n ?? 0) };
}
