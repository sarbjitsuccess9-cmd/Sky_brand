import "server-only";
import { one, query } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { SELLER_ID_SQL, SELLER_JOINS, SELLER_NAME_SQL, SELLER_ROLE_SQL, type SellerRole } from "@/features/catalog/channels";

// Customer-facing order reads (account, tracking, success page).

export type OrderRow = {
  id: number;
  code: string;
  client_id: number | null;
  source: string;
  source_user_id: string | null;
  total_amount: number;
  delivery_address: string;
  recipient_name: string | null;
  recipient_email: string | null;
  recipient_phone: string | null;
  payment_method: string | null;
  payment_status: string | null;
  tracking_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_mobile: string | null;
  notes: string | null;
  status: number;
  date_created: string;
  date_updated: string | null;
};

export type OrderItemRow = {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  price: number;
  total: number;
  image_path: string | null;
  eb_vendor_id: number | null;
  seller_name: string | null;
  seller_role: SellerRole;
  seller_id: number;
};

export type StatusLogRow = { status: string; notes: string | null; date_created: string };

const ORDER_COLS = `id, code, client_id, source, source_user_id, total_amount, delivery_address, recipient_name, recipient_email,
  recipient_phone, payment_method, payment_status, tracking_id, customer_name, customer_email, customer_mobile, notes, status, date_created, date_updated`;

export async function getOrderByCode(code: string): Promise<OrderRow | null> {
  return one<OrderRow>(`SELECT ${ORDER_COLS} FROM order_list WHERE code = ? LIMIT 1`, [code.trim().toUpperCase()]);
}

export async function getOrderItems(orderId: number): Promise<OrderItemRow[]> {
  return query<OrderItemRow>(
    `SELECT i.id, i.product_id, i.product_name, i.quantity, i.price, i.total, p.image_path, p.eb_vendor_id,
            ${SELLER_NAME_SQL} AS seller_name, ${SELLER_ROLE_SQL} AS seller_role, ${SELLER_ID_SQL} AS seller_id
     FROM order_items i
     LEFT JOIN product_list p ON p.id = i.product_id
     ${SELLER_JOINS}
     WHERE i.order_id = ? ORDER BY i.id`,
    [orderId],
  );
}

export async function getStatusLog(orderId: number): Promise<StatusLogRow[]> {
  return query<StatusLogRow>("SELECT status, notes, date_created FROM order_status_log WHERE order_id = ? ORDER BY date_created, id", [orderId]);
}

export type OrderListRow = OrderRow & { item_count: number; first_image: string | null; first_name: string | null };

export async function listCustomerOrders(clientId: number): Promise<OrderListRow[]> {
  return query<OrderListRow>(
    `SELECT o.*,
            (SELECT COALESCE(SUM(i.quantity),0) FROM order_items i WHERE i.order_id = o.id) AS item_count,
            (SELECT p.image_path FROM order_items i JOIN product_list p ON p.id = i.product_id WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS first_image,
            (SELECT i.product_name FROM order_items i WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS first_name
     FROM order_list o WHERE o.client_id = ? ORDER BY o.date_created DESC, o.id DESC`,
    [clientId],
  );
}

export async function customerOrderStats(clientId: number) {
  return one<{ orders: number; spent: number; active: number }>(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN status NOT IN (5,6) THEN total_amount END),0) AS spent,
            SUM(CASE WHEN status IN (0,1,2,3) THEN 1 ELSE 0 END) AS active
     FROM order_list WHERE client_id = ?`,
    [clientId],
  );
}

/* ── Parcels & returns ─────────────────────────────────────────────────────────────────── */

export type OrderShippingRow = { seller_role: string; seller_id: number; seller_name: string | null; items_total: number; charge: number; eta_days: number | null; rule: string | null };

/** Per-seller courier lines saved at checkout (sky_order_shipping). Older orders have none. */
export async function listOrderShipping(orderId: number): Promise<OrderShippingRow[]> {
  return query<OrderShippingRow>("SELECT seller_role, seller_id, seller_name, items_total, charge, eta_days, rule FROM sky_order_shipping WHERE order_id = ? ORDER BY id", [orderId]);
}

export type OrderReturnRow = {
  id: number;
  order_item_id: number | null;
  product_name: string;
  quantity: number;
  reason: string;
  refund_amount: number;
  status: "requested" | "approved" | "picked_up" | "refunded" | "rejected";
  seller_note: string | null;
  requested_by: string;
  created_at: string;
};

export async function listOrderReturns(orderId: number): Promise<OrderReturnRow[]> {
  return query<OrderReturnRow>(
    `SELECT id, order_item_id, product_name, quantity, reason, refund_amount, status, seller_note, requested_by, created_at
     FROM seller_returns WHERE order_id = ? ORDER BY id`,
    [orderId],
  );
}

export type ReturnEligibility = OrderItemRow & {
  order_item_id: number;
  window_days: number;
  last_day: string | null; // ISO date the window closes
  can_return: boolean;
  reason_blocked: string | null;
};

/** Which items of a delivered order can still be returned (each seller's return window, from the delivery date). */
export async function returnEligibility(order: Pick<OrderRow, "id" | "status" | "date_updated" | "date_created">): Promise<ReturnEligibility[]> {
  const [items, delivered, open, siteWindow] = await Promise.all([
    getOrderItems(order.id),
    one<{ at: string }>("SELECT MIN(date_created) AS at FROM order_status_log WHERE order_id = ? AND status = '4'", [order.id]),
    query<{ order_item_id: number }>("SELECT order_item_id FROM seller_returns WHERE order_id = ? AND status <> 'rejected' AND order_item_id IS NOT NULL", [order.id]),
    getSetting("return_window_days", "7"),
  ]);
  const sellers = [...new Set(items.filter((i) => i.seller_role === "vendor" || i.seller_role === "retailer").map((i) => `${i.seller_role}:${i.seller_id}`))];
  const windows = new Map<string, number>();
  if (sellers.length) {
    const rows = await query<{ seller_role: string; seller_id: number; return_window_days: number }>(
      `SELECT seller_role, seller_id, return_window_days FROM seller_profiles WHERE ${sellers.map(() => "(seller_role = ? AND seller_id = ?)").join(" OR ")}`,
      sellers.flatMap((k) => k.split(":")).map((x, i) => (i % 2 ? Number(x) : x)),
    );
    for (const r of rows) windows.set(`${r.seller_role}:${r.seller_id}`, Number(r.return_window_days));
  }
  const deliveredAt = order.status === 4 ? new Date(delivered?.at ?? order.date_updated ?? order.date_created) : null;
  const taken = new Set(open.map((o) => Number(o.order_item_id)));
  return items.map((it) => {
    const key = `${it.seller_role}:${it.seller_id}`;
    const window = windows.get(key) ?? (it.seller_role === "vendor" || it.seller_role === "retailer" ? 7 : Math.max(0, Number(siteWindow) || 7));
    const last = deliveredAt ? new Date(deliveredAt.getTime() + window * 86_400_000) : null;
    let reason: string | null = null;
    if (order.status !== 4) reason = "Returns open once the order is delivered.";
    else if (window === 0) reason = "This seller doesn't accept returns.";
    else if (taken.has(it.id)) reason = "A return is already open for this item.";
    else if (last && Date.now() > last.getTime()) reason = `The ${window}-day return window has closed.`;
    return { ...it, order_item_id: it.id, window_days: window, last_day: last ? last.toISOString() : null, can_return: !reason, reason_blocked: reason };
  });
}
