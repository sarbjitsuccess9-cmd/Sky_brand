import "server-only";
import { one, query } from "@/lib/db";
import { stateFromAddress } from "./gst";
import { addDaysISO, num, r2, todayISO } from "./money";
import { getProfile } from "./queries";
import type { BillFromOrders, InvoiceInput, LineInput, Owner, OrderBilled, OrderBillRow, OrderFilters, PaymentMethod } from "./types";

// "Create from orders": the owner's real orders → bill lines. Entrepreneur = orders that contain at least one of their
// products (order_items → product_list.eb_vendor_id, covers storefront + marketplace); admin = marketplace/storefront orders (and MLM when asked).
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const ACTIVE = "i.is_deleted = 0 AND i.status IN ('draft','issued')";

/** SQL fragment + params restricting `order_list o` to this owner's orders. null = this owner type has no orders. */
function scope(owner: Owner, source?: string): { sql: string; params: unknown[] } | null {
  if (owner.role === "entrepreneur")
    return { sql: "EXISTS (SELECT 1 FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.eb_vendor_id = ?)", params: [owner.id] };
  if (owner.role === "admin") {
    if (source && source !== "all" && ["marketplace", "storefront", "sky_mlm"].includes(source)) return { sql: "o.source = ?", params: [source] };
    return source === "all" ? { sql: "1 = 1", params: [] } : { sql: "o.source IN ('marketplace','storefront')", params: [] };
  }
  return null;
}
/** The amount of an order that belongs to this owner (their own items only; admin = whole order). */
const myTotalSql = (owner: Owner) =>
  owner.role === "entrepreneur"
    ? "(SELECT COALESCE(SUM(oi.total),0) FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.eb_vendor_id = ?)"
    : "o.total_amount";

/** order id → the active (draft/issued) bill of this owner that covers it. */
export async function billedMap(owner: Owner, orderIds: number[]): Promise<Map<number, OrderBilled>> {
  const m = new Map<number, OrderBilled>();
  if (!orderIds.length) return m;
  const rows = await query<R>(
    `SELECT l.order_id, i.id, i.invoice_no, i.status FROM inv_invoice_orders l JOIN inv_invoices i ON i.id = l.invoice_id
     WHERE l.owner_role = ? AND l.owner_id = ? AND l.order_id IN (?) AND ${ACTIVE} ORDER BY (i.status = 'issued') ASC, i.id ASC`,
    [owner.role, owner.id, orderIds],
  );
  for (const r of rows) m.set(r.order_id, { invoiceId: r.id, invoiceNo: r.invoice_no, status: r.status }); // issued (sorted last) wins
  return m;
}

export async function listOrdersForBilling(owner: Owner, f: OrderFilters = {}): Promise<{ rows: OrderBillRow[]; total: number; page: number; pageSize: number }> {
  const pageSize = Math.min(500, f.pageSize ?? 20);
  const page = Math.max(1, f.page ?? 1);
  const sc = scope(owner, f.source);
  if (!sc) return { rows: [], total: 0, page, pageSize };
  const w = [sc.sql];
  const p: unknown[] = [...sc.params];
  if (f.status !== undefined && f.status !== null) (w.push("o.status = ?"), p.push(f.status));
  if (f.q?.trim()) {
    w.push("(o.code LIKE ? OR o.customer_name LIKE ? OR o.recipient_name LIKE ? OR o.customer_email LIKE ? OR o.customer_mobile LIKE ?)");
    const l = like(f.q.trim());
    p.push(l, l, l, l, l);
  }
  if (f.from) (w.push("o.date_created >= ?"), p.push(`${f.from} 00:00:00`));
  if (f.to) (w.push("o.date_created <= ?"), p.push(`${f.to} 23:59:59`));
  const link = `EXISTS (SELECT 1 FROM inv_invoice_orders l JOIN inv_invoices i ON i.id = l.invoice_id WHERE l.order_id = o.id AND l.owner_role = ? AND l.owner_id = ? AND ${ACTIVE})`;
  if (f.billed === "unbilled") (w.push(`NOT ${link}`), p.push(owner.role, owner.id));
  if (f.billed === "billed") (w.push(link), p.push(owner.role, owner.id));
  const where = w.join(" AND ");
  const total = Number((await one<R>(`SELECT COUNT(*) AS n FROM order_list o WHERE ${where}`, p))?.n ?? 0);
  const mine = owner.role === "entrepreneur" ? [owner.id, owner.id] : [];
  const rows = await query<R>(
    `SELECT o.id, o.code, o.date_created, o.customer_name, o.recipient_name, o.customer_mobile, o.recipient_phone, o.customer_email, o.status, o.payment_status, o.payment_method, o.source,
            ${myTotalSql(owner)} AS my_total,
            (SELECT COUNT(*) FROM order_items oi2 ${owner.role === "entrepreneur" ? "JOIN product_list p2 ON p2.id = oi2.product_id" : ""} WHERE oi2.order_id = o.id ${owner.role === "entrepreneur" ? "AND p2.eb_vendor_id = ?" : ""}) AS n_items,
            (SELECT oi3.product_name FROM order_items oi3 ${owner.role === "entrepreneur" ? "JOIN product_list p3 ON p3.id = oi3.product_id" : ""} WHERE oi3.order_id = o.id ${owner.role === "entrepreneur" ? "AND p3.eb_vendor_id = ?" : ""} ORDER BY oi3.id LIMIT 1) AS first_item
     FROM order_list o WHERE ${where} ORDER BY o.date_created DESC, o.id DESC LIMIT ? OFFSET ?`,
    owner.role === "entrepreneur" ? [owner.id, owner.id, owner.id, ...p, pageSize, (page - 1) * pageSize] : [...mine, ...p, pageSize, (page - 1) * pageSize],
  );
  const bm = await billedMap(owner, rows.map((r) => r.id));
  return {
    total, page, pageSize,
    rows: rows.map((r) => ({
      id: r.id, code: r.code, date: r.date_created, customerName: r.recipient_name || r.customer_name || "Customer", customerMobile: r.customer_mobile || r.recipient_phone || "", customerEmail: r.customer_email || "",
      status: r.status, paymentStatus: r.payment_status ?? "", paymentMethod: r.payment_method ?? "", source: r.source ?? "", total: r2(num(r.my_total)), itemCount: Number(r.n_items), firstItem: r.first_item ?? "", billed: bm.get(r.id) ?? null,
    })),
  };
}

// ---------------------------------------------------------------- build a bill from orders
const PAY: Record<string, PaymentMethod> = { upi: "upi", card: "card", razorpay: "card", online: "card", netbanking: "bank", neft: "bank", cod: "cash" };

async function resolveItemMeta(owner: Owner, name: string, taxField: string | null | undefined) {
  const clean = name.replace(/\s+/g, " ").trim();
  const mine = await one<R>("SELECT hsn_sac, unit, gst_rate FROM inv_products WHERE owner_role = ? AND owner_id = ? AND is_deleted = 0 AND LOWER(name) = LOWER(?) LIMIT 1", [owner.role, owner.id, clean]);
  let cat = await one<R>("SELECT id, hsn_sac, unit, gst_rate FROM inv_catalog WHERE is_active = 1 AND LOWER(name) = LOWER(?) LIMIT 1", [clean]);
  if (!cat) {
    const words = clean.split(/[^A-Za-z0-9]+/).filter((w) => w.length >= 3).slice(0, 3);
    if (words.length) cat = await one<R>(`SELECT id, hsn_sac, unit, gst_rate FROM inv_catalog WHERE is_active = 1 AND ${words.map(() => "name LIKE ?").join(" AND ")} ORDER BY CHAR_LENGTH(name) LIMIT 1`, words.map((w) => like(w)));
  }
  const taxN = taxField != null && taxField !== "" && Number.isFinite(parseFloat(taxField)) ? parseFloat(taxField) : null;
  return {
    hsn: String(mine?.hsn_sac || cat?.hsn_sac || ""), unit: String(mine?.unit || cat?.unit || "pcs"),
    gst: taxN !== null ? taxN : mine ? num(mine.gst_rate) : cat ? num(cat.gst_rate) : 18, catalogId: cat?.id ?? null, fromCatalog: !mine && !!cat,
  };
}

/**
 * Orders → a ready-to-edit bill. Prices are treated as GST-inclusive when `inclusive` (shop prices usually are): the base rate is price ÷ (1 + GST).
 * Shipping becomes a charge line; an order-level discount (items + shipping − order total) is spread over the item lines.
 */
export async function buildBillFromOrders(owner: Owner, ids: number[], opt: { inclusive?: boolean } = {}): Promise<BillFromOrders | { error: string }> {
  const inclusive = opt.inclusive !== false;
  const sc = scope(owner, "all");
  if (!sc || !ids.length) return { error: "Pick at least one order." };
  const orders = await query<R>(`SELECT o.* FROM order_list o WHERE o.id IN (?) AND ${sc.sql} ORDER BY o.date_created, o.id`, [ids, ...sc.params]);
  if (orders.length !== new Set(ids).size) return { error: "One of those orders isn't in your list, so it can't be billed here." };
  const cancelled = orders.filter((o) => o.status === 5);
  if (cancelled.length) return { error: `${cancelled.map((o) => o.code).join(", ")} ${cancelled.length > 1 ? "were" : "was"} cancelled — nothing to bill.` };
  const profile = await getProfile(owner);
  const warnings: string[] = [];
  const lines: LineInput[] = [];
  const keys = new Set<string>();
  let shipTotal = 0;
  for (const o of orders) {
    keys.add((o.customer_mobile || o.recipient_phone || o.customer_email || o.customer_name || "").toString().toLowerCase().replace(/\D/g, "") || (o.customer_email || o.customer_name || "").toLowerCase());
    if (o.status === 6) warnings.push(`${o.code} was returned — a credit note is usually the right document.`);
    let items = await query<R>(
      `SELECT oi.product_id, oi.product_name, oi.quantity, oi.price, oi.total, p.tax
       FROM order_items oi LEFT JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = ? ${owner.role === "entrepreneur" ? "AND p.eb_vendor_id = ?" : ""} ORDER BY oi.id`,
      owner.role === "entrepreneur" ? [o.id, owner.id] : [o.id],
    );
    if (!items.length && owner.role === "admin") {
      try {
        const j = JSON.parse(o.order_items ?? "[]") as { name: string; price: number; qty: number }[];
        items = j.map((x) => ({ product_id: null, product_name: x.name, quantity: x.qty, price: x.price, total: x.price * x.qty, tax: null }));
      } catch { /* ignore */ }
    }
    if (!items.length) { warnings.push(`${o.code} has no items on record.`); continue; }
    const sumItems = items.reduce((s, i) => s + num(i.total), 0);
    const ship = await one<R>(
      owner.role === "entrepreneur" ? "SELECT COALESCE(SUM(charge),0) AS c FROM sky_order_shipping WHERE order_id = ? AND seller_role = 'entrepreneur' AND seller_id = ?" : "SELECT COALESCE(SUM(charge),0) AS c FROM sky_order_shipping WHERE order_id = ?",
      owner.role === "entrepreneur" ? [o.id, owner.id] : [o.id],
    );
    const shipping = num(ship?.c);
    const allItemsTotal = num((await one<R>("SELECT COALESCE(SUM(total),0) AS s FROM order_items WHERE order_id = ?", [o.id]))?.s);
    const whole = Math.abs(allItemsTotal - sumItems) < 0.01; // order has only this owner's items
    const discount = whole ? Math.max(0, r2(allItemsTotal + shipping - num(o.total_amount))) : 0;
    if (!whole) warnings.push(`${o.code} also has items from other sellers — only yours are billed.`);
    for (const it of items) {
      const meta = await resolveItemMeta(owner, String(it.product_name), it.tax);
      const qty = Math.max(0.001, num(it.quantity));
      const unitIncl = num(it.price) || num(it.total) / qty;
      const share = sumItems > 0 && discount > 0 ? (discount * num(it.total)) / (sumItems + 0) : 0; // inclusive discount of this line
      const k = inclusive ? 1 + meta.gst / 100 : 1;
      lines.push({
        kind: "item", name: String(it.product_name).slice(0, 255), description: `Order ${o.code}`, hsn: meta.hsn, qty, unit: meta.unit, rate: r2(unitIncl / k), discType: "amt", discValue: r2(share / k),
        gstRate: profile.gstRegistered ? meta.gst : 0, cessRate: 0, productId: null, catalogId: meta.catalogId,
      });
    }
    shipTotal += shipping;
    if (shipping > 0) lines.push({ kind: "charge", name: `Shipping (${o.code})`, description: "", hsn: "", qty: 1, unit: "svc", rate: r2(shipping / (inclusive ? 1.18 : 1)), discType: "amt", discValue: 0, gstRate: profile.gstRegistered ? 18 : 0, cessRate: 0, productId: null, catalogId: null });
  }
  if (!lines.length) return { error: "These orders have no billable items." };
  const first = orders[0]!;
  const address = String(first.delivery_address ?? "").replace(/\s*,\s*,/g, ",").trim();
  const state = stateFromAddress(address);
  const paidAll = orders.every((o) => o.payment_status === "paid");
  const method = PAY[String(first.payment_method ?? "").toLowerCase()] ?? "";
  const today = todayISO();
  const docType = profile.gstRegistered ? "tax_invoice" : "bill_of_supply";
  const input: InvoiceInput = {
    docType, invoiceDate: today, dueDate: paidAll ? null : addDaysISO(today, profile.defaultDueDays),
    customer: { id: null, name: String(first.recipient_name || first.customer_name || "Customer"), gstin: "", pan: "", mobile: String(first.customer_mobile || first.recipient_phone || ""), email: String(first.customer_email || ""), stateCode: state, billing: address, shipping: address },
    placeOfSupply: state || profile.stateCode, reverseCharge: false, lines, paymentMethod: method, paymentStatus: paidAll ? "paid" : "pending", paidAmount: 0, paymentRef: "",
    notes: `${profile.defaultNotes ? `${profile.defaultNotes}\n` : ""}Against ${orders.length > 1 ? "orders" : "order"} ${orders.map((o) => o.code).join(", ")}`.trim(), terms: profile.defaultTerms, template: "",
  };
  if (!state) warnings.push("We couldn't tell the customer's state from the address — check the place of supply.");
  void shipTotal;
  return { input, orders: orders.map((o) => ({ id: o.id, code: o.code, status: o.status })), warnings, sameCustomer: keys.size <= 1 };
}

/** Orders of this owner that exist (ownership check) → id/code/status. */
export async function ownedOrders(owner: Owner, ids: number[], conn?: Parameters<typeof query>[2]): Promise<{ id: number; code: string; status: number }[]> {
  const sc = scope(owner, "all");
  if (!sc || !ids.length) return [];
  return query<{ id: number; code: string; status: number }>(`SELECT o.id, o.code, o.status FROM order_list o WHERE o.id IN (?) AND ${sc.sql}`, [ids, ...sc.params], conn);
}

/** Orders linked to a bill (for resuming a draft / showing on the bill). */
export async function ordersOfInvoice(owner: Owner, invoiceId: number): Promise<{ id: number; code: string }[]> {
  return query<{ id: number; code: string }>(
    "SELECT o.id, o.code FROM inv_invoice_orders l JOIN order_list o ON o.id = l.order_id WHERE l.invoice_id = ? AND l.owner_role = ? AND l.owner_id = ? ORDER BY o.id",
    [invoiceId, owner.role, owner.id],
  );
}

/** Distinct customers behind this owner's orders (newest first) — used to promote them to saved customers. */
export async function orderCustomers(owner: Owner): Promise<{ name: string; mobile: string; email: string; address: string }[]> {
  const sc = scope(owner, "all");
  if (!sc) return [];
  const rows = await query<R>(
    `SELECT o.customer_name, o.recipient_name, o.customer_mobile, o.recipient_phone, o.customer_email, o.delivery_address FROM order_list o WHERE ${sc.sql} AND o.status <> 5 ORDER BY o.id DESC LIMIT 3000`,
    sc.params,
  );
  const seen = new Set<string>();
  const out: { name: string; mobile: string; email: string; address: string }[] = [];
  for (const r of rows) {
    const mobile = String(r.customer_mobile || r.recipient_phone || "").trim();
    const email = String(r.customer_email || "").trim().toLowerCase();
    const name = String(r.recipient_name || r.customer_name || "").trim();
    const key = mobile.replace(/\D/g, "") || email || name.toLowerCase();
    if (!key || !name || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, mobile, email, address: String(r.delivery_address ?? "").replace(/\s*,\s*,/g, ",").trim() });
  }
  return out;
}
