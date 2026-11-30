import "server-only";
import { one, query } from "@/lib/db";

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
            COALESCE(e.business_name, 'Sky Brand Official') AS seller_name
     FROM order_items i
     LEFT JOIN product_list p ON p.id = i.product_id
     LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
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
