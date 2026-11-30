import "server-only";
import { one, query } from "@/lib/db";

// Orders that contain at least one of this entrepreneur's products (order_items → product_list.eb_vendor_id).

export type MyOrder = {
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

export async function listMyOrders(uid: number, opts: { status?: number | null; search?: string; limit?: number; offset?: number } = {}): Promise<MyOrder[]> {
  const where: string[] = ["p.eb_vendor_id = ?"];
  const params: unknown[] = [uid, uid, uid];
  if (opts.status !== undefined && opts.status !== null) (where.push("o.status = ?"), params.push(opts.status));
  if (opts.search) {
    where.push("(o.code LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ?)");
    const s = `%${opts.search}%`;
    params.push(s, s, s);
  }
  params.push(opts.limit ?? 50, opts.offset ?? 0);
  return query<MyOrder>(
    `SELECT o.id, o.code, o.customer_name, o.customer_email, o.status, o.payment_method, o.payment_status, o.date_created,
            SUM(oi.total) AS my_total, COUNT(oi.id) AS my_items,
            (SELECT oi2.product_name FROM order_items oi2 JOIN product_list p2 ON p2.id = oi2.product_id WHERE oi2.order_id = o.id AND p2.eb_vendor_id = ? ORDER BY oi2.id LIMIT 1) AS first_item,
            (SELECT p3.image_path FROM order_items oi3 JOIN product_list p3 ON p3.id = oi3.product_id WHERE oi3.order_id = o.id AND p3.eb_vendor_id = ? ORDER BY oi3.id LIMIT 1) AS image
     FROM order_list o
     JOIN order_items oi ON oi.order_id = o.id
     JOIN product_list p ON p.id = oi.product_id
     WHERE ${where.join(" AND ")}
     GROUP BY o.id
     ORDER BY o.date_created DESC
     LIMIT ? OFFSET ?`,
    params,
  );
}

export async function orderStatusCounts(uid: number): Promise<Record<number, number>> {
  const rows = await query<{ status: number; n: number }>(
    `SELECT o.status, COUNT(DISTINCT o.id) AS n FROM order_list o
     JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
     WHERE p.eb_vendor_id = ? GROUP BY o.status`,
    [uid],
  );
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
}

export type OrderDetail = {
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
};

export async function getMyOrder(uid: number, code: string): Promise<OrderDetail | null> {
  const o = await one<Omit<OrderDetail, "items" | "log">>(
    `SELECT o.id, o.code, o.status, o.customer_name, o.customer_email, o.customer_mobile, o.recipient_name, o.recipient_phone,
            o.delivery_address, o.payment_method, o.payment_status, o.tracking_id, o.total_amount, o.notes, o.date_created
     FROM order_list o
     WHERE o.code = ? AND EXISTS (SELECT 1 FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.eb_vendor_id = ?)`,
    [code, uid],
  );
  if (!o) return null;
  const items = await query<OrderDetail["items"][number]>(
    `SELECT oi.id, oi.product_id, oi.product_name, oi.quantity, oi.price, oi.total, p.image_path, IF(p.eb_vendor_id = ?, 1, 0) AS mine
     FROM order_items oi LEFT JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = ? ORDER BY oi.id`,
    [uid, o.id],
  );
  const log = await query<OrderDetail["log"][number]>("SELECT status, notes, date_created FROM order_status_log WHERE order_id = ? ORDER BY date_created, id", [o.id]);
  return { ...o, items, log };
}

export type DayPoint = { date: string; value: number; orders: number };

/** Daily revenue (their items only) for the last `days` days, zero-filled. Cancelled/returned orders excluded. */
export async function revenueSeries(uid: number, days = 30): Promise<DayPoint[]> {
  const rows = await query<{ d: string; rev: number; orders: number }>(
    `SELECT DATE_FORMAT(o.date_created, '%Y-%m-%d') AS d, SUM(oi.total) AS rev, COUNT(DISTINCT o.id) AS orders
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE p.eb_vendor_id = ? AND o.status NOT IN (5, 6) AND o.date_created >= CURDATE() - INTERVAL ? DAY
     GROUP BY d`,
    [uid, days - 1],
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

export async function topProducts(uid: number, days = 30, limit = 3) {
  return query<{ product_id: number; name: string; image_path: string | null; units: number; revenue: number }>(
    `SELECT oi.product_id, p.name, p.image_path, SUM(oi.quantity) AS units, SUM(oi.total) AS revenue
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE p.eb_vendor_id = ? AND o.status NOT IN (5, 6) AND o.date_created >= NOW() - INTERVAL ? DAY
     GROUP BY oi.product_id ORDER BY revenue DESC LIMIT ?`,
    [uid, days, limit],
  );
}

export async function repeatCustomers(uid: number) {
  const r = await one<{ customers: number; repeat_n: number }>(
    `SELECT COUNT(*) AS customers, SUM(n > 1) AS repeat_n FROM (
       SELECT o.customer_email, COUNT(DISTINCT o.id) AS n FROM order_list o
       JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
       WHERE p.eb_vendor_id = ? AND o.customer_email IS NOT NULL GROUP BY o.customer_email) t`,
    [uid],
  );
  return { customers: Number(r?.customers ?? 0), repeat: Number(r?.repeat_n ?? 0) };
}

/** Revenue + orders for the last N days and the N days before that. */
export async function periodTotals(uid: number, days = 30) {
  const r = await one<{ rev: number; orders: number; prev_rev: number; prev_orders: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN o.date_created >= NOW() - INTERVAL ? DAY THEN oi.total END), 0) AS rev,
       COUNT(DISTINCT CASE WHEN o.date_created >= NOW() - INTERVAL ? DAY THEN o.id END) AS orders,
       COALESCE(SUM(CASE WHEN o.date_created < NOW() - INTERVAL ? DAY AND o.date_created >= NOW() - INTERVAL ? DAY THEN oi.total END), 0) AS prev_rev,
       COUNT(DISTINCT CASE WHEN o.date_created < NOW() - INTERVAL ? DAY AND o.date_created >= NOW() - INTERVAL ? DAY THEN o.id END) AS prev_orders
     FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE p.eb_vendor_id = ? AND o.status NOT IN (5, 6)`,
    [days, days, days, days * 2, days, days * 2, uid],
  );
  return { rev: Number(r?.rev ?? 0), orders: Number(r?.orders ?? 0), prevRev: Number(r?.prev_rev ?? 0), prevOrders: Number(r?.prev_orders ?? 0) };
}
