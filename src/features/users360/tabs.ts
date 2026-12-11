import "server-only";
import { one, query } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { statusLabel, statusTone } from "@/features/orders/status";
import { OWNER_COLUMN, ROLE_DEFS, userHref, type UserRole } from "./roles";
import type { Cell, Pane, Stat, TableSection, Tone } from "./types";

// One loader per tab of the 360 page. Every query filters by this one account. Contact details of OTHER people are never shown here.
const inr = (n: unknown) => `₹${Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const when = (v: unknown) => (v ? String(v).slice(0, 16) : "");
const pill = (t: string, tone: Tone = "muted"): Cell => ({ t, tone });
const link = (t: string, href: string): Cell => ({ t, href });
const mono = (t: string | number | null | undefined): Cell => ({ t: String(t ?? ""), mono: true });
const sec = (title: string, columns: TableSection["columns"], rows: TableSection["rows"], empty: string, note?: string): TableSection => ({ title, columns, rows, empty, note });
const col = (key: string, label: string, right = false) => ({ key, label, align: right ? ("right" as const) : undefined });
const safe = async <T>(p: Promise<T[]>): Promise<T[]> =>
  p.catch((e: Error) => {
    console.error("[users360] query failed:", e.message);
    return [];
  });
const TONE: Record<string, Tone> = {
  paid: "ok", delivered: "ok", done: "ok", approved: "ok", completed: "ok", closed: "muted", open: "warn", pending: "warn", requested: "warn", new: "warn", queued: "warn", created: "muted",
  failed: "sale", cancelled: "sale", rejected: "sale", refunded: "muted", assigned: "brand", in_progress: "brand", confirmed: "brand", offline_pending: "warn", enrolled: "brand", registered: "brand",
};
const tone = (s: string): Tone => TONE[s] ?? "muted";

/* ── Plan & billing ─────────────────────────────────────────────────────────────────────────── */
export async function planPane(role: UserRole, id: number, ctx: { plan: string | null; planEnds: string | null; planSub: string | null }): Promise<Pane> {
  const stats: Stat[] = [];
  const sections: TableSection[] = [];
  if (role === "entrepreneur") {
    const kind = /^TRIAL/.test(ctx.planSub ?? "") ? "Free trial" : /^FREE-/.test(ctx.planSub ?? "") ? "Free months" : /^ADMIN/.test(ctx.planSub ?? "") ? "Set by staff" : ctx.planSub ? "Paid" : "—";
    const days = ctx.planEnds ? Math.ceil((new Date(ctx.planEnds).getTime() - Date.now()) / 864e5) : null;
    stats.push({ label: "Current plan", value: (ctx.plan ?? "—").replace(/^./, (c) => c.toUpperCase()), hint: kind }, { label: "Plan ends", value: ctx.planEnds ?? "—", hint: days === null ? undefined : days < 0 ? `${-days} days ago` : `in ${days} days`, tone: days !== null && days < 0 ? "sale" : days !== null && days <= 7 ? "warn" : undefined });
    const subs = await safe(query<{ id: number; plan_id: string; name: string | null; price: number | null; kind: string; starts_on: string | null; ends_on: string | null; payment_id: number | null; created_at: string }>(
      "SELECT s.id, s.plan_id, p.plan_name AS name, p.plan_price AS price, s.kind, s.starts_on, s.ends_on, s.payment_id, s.created_at FROM sky_plan_subscriptions s LEFT JOIN subscription_plans p ON p.plan_id = s.plan_id AND p.plan_type = 'eb_vendor' WHERE s.entrepreneur_id = ? ORDER BY s.id DESC LIMIT 50",
      [id],
    ));
    sections.push(sec("Plan history", [col("plan", "Plan"), col("kind", "Type"), col("from", "From"), col("to", "Until"), col("price", "List price / month", true), col("pay", "Payment"), col("at", "Recorded")],
      subs.map((s) => ({ plan: s.name ?? s.plan_id, kind: pill(s.kind, s.kind === "paid" ? "ok" : s.kind === "admin" ? "dark" : "muted"), from: s.starts_on, to: s.ends_on, price: s.price ? inr(s.price) : "Free", pay: s.payment_id ? mono(`#${s.payment_id}`) : "", at: when(s.created_at) })), "No plan changes recorded yet."));
  } else if (role === "franchise" || role === "retailer" || role === "vendor") {
    stats.push({ label: "Plan", value: ctx.plan ?? "—" }, { label: "Plan ends", value: ctx.planEnds ?? "—" });
    sections.push(sec("Subscription", [], [], "Plan details are in Profile. Plan changes on this kind of account are made by the owning team."));
  } else {
    sections.push(sec("Plans", [], [], "This kind of account has no paid plan."));
  }
  const pays = await paymentRows(role, id);
  sections.push(sec("Plan & service payments", pays.columns, pays.rows.filter((r) => /plan|subscription/i.test(String((r.purpose as { t?: string })?.t ?? r.purpose))), "No plan payments yet."));
  return { stats, sections };
}

/* ── Payments ───────────────────────────────────────────────────────────────────────────────── */
async function paymentRows(role: UserRole, id: number) {
  const rows = await safe(query<{ id: number; purpose: string; description: string | null; total: number; mode: string; status: string; razorpay_payment_id: string | null; created_at: string; paid_at: string | null }>(
    "SELECT id, purpose, description, total, mode, status, razorpay_payment_id, created_at, paid_at FROM sky_payments WHERE payer_role = ? AND payer_id = ? ORDER BY id DESC LIMIT 100",
    [role, id],
  ));
  return {
    columns: [col("id", "#"), col("purpose", "For"), col("desc", "Description"), col("total", "Amount", true), col("mode", "Mode"), col("status", "Status"), col("ref", "Gateway ref"), col("at", "Created")],
    rows: rows.map((p) => ({ id: mono(p.id), purpose: { t: p.purpose } as Cell, desc: p.description ?? "", total: inr(p.total), mode: p.mode, status: pill(p.status.replace("_", " "), tone(p.status)), ref: mono(p.razorpay_payment_id ?? ""), at: when(p.paid_at ?? p.created_at) })),
    raw: rows,
  };
}

export async function paymentsPane(role: UserRole, id: number): Promise<Pane> {
  const p = await paymentRows(role, id);
  const paid = p.raw.filter((r) => r.status === "paid");
  const stats: Stat[] = [
    { label: "Paid to Sky", value: inr(paid.reduce((a, r) => a + Number(r.total), 0)), hint: `${paid.length} payments` },
    { label: "Waiting / failed", value: String(p.raw.filter((r) => r.status !== "paid" && r.status !== "refunded").length) },
  ];
  const sections = [sec("Payments through Sky", p.columns, p.rows, "No payments yet.")];
  if (role === "entrepreneur") {
    const g = await safe(query<{ id: number; gateway: string; ref: string; amount: number; status: string; created_at: string }>(
      "SELECT id, gateway, ref, amount, status, created_at FROM sky_gateway_orders WHERE eb_vendor_id = ? ORDER BY id DESC LIMIT 50", [id]));
    sections.push(sec("Payments received through their own gateway", [col("gw", "Gateway"), col("ref", "Reference"), col("amount", "Amount", true), col("status", "Status"), col("at", "Created")],
      g.map((x) => ({ gw: x.gateway, ref: mono(x.ref), amount: inr(x.amount), status: pill(x.status, tone(x.status)), at: when(x.created_at) })), "None."));
  }
  if (role === "network") {
    const w = await safe(query<{ id: number; amount: number; status: string; reference: string | null; requested_at: string; processed_at: string | null }>(
      "SELECT id, amount, status, reference, requested_at, processed_at FROM mlm_withdrawals WHERE member_id = ? ORDER BY id DESC LIMIT 50", [id]));
    sections.push(sec("Withdrawals", [col("id", "#"), col("amount", "Amount", true), col("status", "Status"), col("ref", "Reference"), col("at", "Requested"), col("done", "Processed")],
      w.map((x) => ({ id: mono(x.id), amount: inr(x.amount), status: pill(x.status, tone(x.status)), ref: mono(x.reference ?? ""), at: when(x.requested_at), done: when(x.processed_at) })), "No withdrawals."));
  }
  return { stats, sections };
}

/* ── Orders & returns ───────────────────────────────────────────────────────────────────────── */
export async function ordersPane(role: UserRole, id: number): Promise<Pane> {
  const cols = [col("code", "Order"), col("at", "Placed"), col("who", "Buyer"), col("items", "Items", true), col("total", "Amount", true), col("status", "Status"), col("pay", "Payment")];
  type O = { id: number; code: string; date_created: string; status: number; payment_status: string | null; customer_name: string | null; qty: number | null; total: number };
  const map = (o: O): TableSection["rows"][number] => ({ code: link(o.code, `/admin/orders/${o.id}`), at: when(o.date_created), who: o.customer_name ?? "", items: o.qty ?? "", total: inr(o.total), status: pill(statusLabel(Number(o.status)), statusTone(Number(o.status))), pay: pill(o.payment_status ?? "—", tone(o.payment_status ?? "")) });
  const sections: TableSection[] = [];
  let stats: Stat[] = [];
  let orders: O[] = [];
  if (role === "customer") {
    orders = await safe(query<O>(
      "SELECT o.id, o.code, o.date_created, o.status, o.payment_status, o.customer_name, (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS qty, o.total_amount AS total FROM order_list o WHERE o.client_id = ? AND o.user_type = 'customer' ORDER BY o.id DESC LIMIT 100", [id]));
    const live = orders.filter((o) => Number(o.status) !== 5 && Number(o.status) !== 6);
    stats = [{ label: "Orders", value: String(orders.length) }, { label: "Spent (not cancelled)", value: inr(live.reduce((a, o) => a + Number(o.total), 0)) }, { label: "Open orders", value: String(orders.filter((o) => Number(o.status) < 4).length) }];
    sections.push(sec("Orders placed", cols, orders.map(map), "No orders yet."));
  } else if (role === "network") {
    orders = await safe(query<O>(
      "SELECT o.id, o.code, o.date_created, o.status, o.payment_status, o.customer_name, (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS qty, o.total_amount AS total FROM mlm_orders mo JOIN order_list o ON o.id = mo.order_id WHERE mo.member_id = ? ORDER BY o.id DESC LIMIT 100", [id]));
    stats = [{ label: "Orders", value: String(orders.length) }, { label: "Spent", value: inr(orders.reduce((a, o) => a + Number(o.total), 0)) }];
    sections.push(sec("Network orders", cols, orders.map(map), "No orders yet."));
  } else if (OWNER_COLUMN[role]) {
    const oc = OWNER_COLUMN[role]!;
    orders = await safe(query<O>(
      `SELECT o.id, o.code, o.date_created, o.status, o.payment_status, o.customer_name, SUM(oi.quantity) AS qty, SUM(oi.total) AS total
       FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id WHERE p.${oc} = ? GROUP BY o.id ORDER BY o.id DESC LIMIT 100`, [id]));
    const live = orders.filter((o) => Number(o.status) !== 5 && Number(o.status) !== 6);
    stats = [{ label: "Orders with their products", value: String(orders.length) }, { label: "Sales value (not cancelled)", value: inr(live.reduce((a, o) => a + Number(o.total), 0)) }, { label: "To fulfil", value: String(orders.filter((o) => Number(o.status) < 4).length), tone: "warn" }];
    sections.push(sec("Orders containing their products", cols, orders.map(map), "No orders yet.", "Only this seller's lines are counted in Amount. Buyer contact details stay with the buyer."));
  } else {
    sections.push(sec("Orders", [], [], "This kind of account does not place or fulfil shop orders."));
  }
  const rcol = role === "customer" ? "r.client_id = ?" : "r.seller_id = ? AND r.seller_role = ?";
  const rparams = role === "customer" ? [id] : [id, role];
  if (role === "customer" || OWNER_COLUMN[role]) {
    const ret = await safe(query<{ id: number; order_id: number; product_name: string; quantity: number; reason: string; refund_amount: number | null; status: string; created_at: string }>(
      `SELECT r.id, r.order_id, r.product_name, r.quantity, r.reason, r.refund_amount, r.status, r.created_at FROM seller_returns r WHERE ${rcol} ORDER BY r.id DESC LIMIT 50`, rparams));
    sections.push(sec("Returns", [col("id", "#"), col("product", "Product"), col("qty", "Qty", true), col("reason", "Reason"), col("refund", "Refund", true), col("status", "Status"), col("at", "Asked")],
      ret.map((r) => ({ id: mono(r.id), product: link(r.product_name, `/admin/orders/${r.order_id}`), qty: r.quantity, reason: r.reason, refund: r.refund_amount ? inr(r.refund_amount) : "", status: pill(r.status.replace("_", " "), tone(r.status)), at: when(r.created_at) })), "No returns."));
  }
  return { stats, sections };
}

/* ── Inventory & products (sellers + entrepreneurs) ─────────────────────────────────────────── */
export const LOW_STOCK = 5;
export type InvProduct = { id: number; name: string; sku: string | null; price: string | null; stock: string | null; status: number; views: number | null; image: string | null };

export async function inventoryPane(role: UserRole, id: number): Promise<Pane> {
  const oc = OWNER_COLUMN[role];
  if (!oc) return { sections: [sec("Inventory", [], [], "Only sellers and entrepreneurs hold products and stock.")] };
  const products = await safe(query<InvProduct>(
    `SELECT id, name, sku, price, stock, status, total_views AS views, image_path AS image FROM product_list WHERE ${oc} = ? AND delete_flag = 0 ORDER BY id DESC LIMIT 300`, [id]));
  const numStock = (s: string | null) => (s !== null && s !== "" && Number.isFinite(Number(s)) ? Number(s) : null);
  const tracked = products.filter((p) => numStock(p.stock) !== null);
  const low = tracked.filter((p) => (numStock(p.stock) ?? 0) > 0 && (numStock(p.stock) ?? 0) <= LOW_STOCK);
  const out = tracked.filter((p) => (numStock(p.stock) ?? 0) <= 0);
  const units = tracked.reduce((a, p) => a + Math.max(0, numStock(p.stock) ?? 0), 0);
  const value = products.reduce((a, p) => a + Math.max(0, numStock(p.stock) ?? 0) * toNumber(p.price), 0);
  const stats: Stat[] = [
    { label: "Products", value: String(products.length), hint: `${products.filter((p) => Number(p.status) === 1).length} live` },
    { label: "Units in stock", value: units.toLocaleString("en-IN"), hint: `worth ~${inr(value)} at selling price` },
    { label: "Low stock", value: String(low.length), hint: `${LOW_STOCK} or fewer`, tone: low.length ? "warn" : undefined },
    { label: "Out of stock", value: String(out.length), tone: out.length ? "sale" : undefined },
  ];
  const stockCell = (p: InvProduct): Cell => {
    const n = numStock(p.stock);
    if (n === null) return p.stock ? String(p.stock) : "not tracked";
    return pill(String(n), n <= 0 ? "sale" : n <= LOW_STOCK ? "warn" : "ok");
  };
  const sections: TableSection[] = [
    sec("Products & stock", [col("id", "#"), col("name", "Product"), col("sku", "SKU"), col("price", "Price", true), col("stock", "Stock"), col("status", "Listing"), col("views", "Views", true)],
      [...low, ...out, ...products.filter((p) => !low.includes(p) && !out.includes(p))].map((p) => ({ id: mono(p.id), name: link(p.name, `/admin/products?q=${encodeURIComponent(String(p.sku || p.name))}`), sku: mono(p.sku ?? ""), price: inr(toNumber(p.price)), stock: stockCell(p), status: pill(Number(p.status) === 1 ? "Live" : "Hidden", Number(p.status) === 1 ? "ok" : "muted"), views: p.views ?? 0 })), "No products yet.",
      "Low and empty stock are listed first. Staff can correct a count below; every correction is recorded as a movement."),
  ];
  // Movements: sales (order_items), returns, and staff adjustments — newest first.
  const sold = await safe(query<{ at: string; order_id: number; code: string; product_id: number; product_name: string; quantity: number; status: number }>(
    `SELECT oi.date_created AS at, o.id AS order_id, o.code, oi.product_id, oi.product_name, oi.quantity, o.status FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
     WHERE p.${oc} = ? ORDER BY oi.id DESC LIMIT 80`, [id]));
  const rets = await safe(query<{ at: string; order_id: number; product_name: string; quantity: number; status: string }>(
    "SELECT created_at AS at, order_id, product_name, quantity, status FROM seller_returns WHERE seller_role = ? AND seller_id = ? ORDER BY id DESC LIMIT 30", [role, id]));
  const adj = await safe(query<{ at: string; product_id: number; name: string | null; kind: string; qty_delta: number; stock_after: number | null; reason: string | null; staff_id: number | null }>(
    "SELECT m.created_at AS at, m.product_id, p.name, m.kind, m.qty_delta, m.stock_after, m.reason, m.staff_id FROM sky_stock_movements m LEFT JOIN product_list p ON p.id = m.product_id WHERE m.owner_role = ? AND m.owner_id = ? ORDER BY m.id DESC LIMIT 40", [role, id]));
  type Mv = { at: string; row: TableSection["rows"][number] };
  const mv: Mv[] = [
    ...sold.map((s) => ({ at: s.at, row: { at: when(s.at), kind: pill("Sold", "brand"), product: s.product_name, qty: `−${s.quantity}`, ref: link(s.code, `/admin/orders/${s.order_id}`), note: Number(s.status) === 5 ? "Order cancelled" : "" } as Record<string, Cell> })),
    ...rets.map((r) => ({ at: r.at, row: { at: when(r.at), kind: pill("Return", "warn"), product: r.product_name, qty: `+${r.quantity}`, ref: link(`Order #${r.order_id}`, `/admin/orders/${r.order_id}`), note: r.status.replace("_", " ") } as Record<string, Cell> })),
    ...adj.map((a) => ({ at: a.at, row: { at: when(a.at), kind: pill(`Staff ${a.kind}`, "dark"), product: a.name ?? `#${a.product_id}`, qty: a.qty_delta > 0 ? `+${a.qty_delta}` : String(a.qty_delta), ref: a.stock_after !== null ? `now ${a.stock_after}` : "", note: a.reason ?? "" } as Record<string, Cell> })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 60);
  sections.push(sec("Stock movements", [col("at", "When"), col("kind", "Movement"), col("product", "Product"), col("qty", "Qty", true), col("ref", "Reference"), col("note", "Note")], mv.map((m) => m.row), "No movements yet.",
    "Sales and returns come from orders; staff corrections are recorded here. Stock itself is the product's stock figure."));
  const rules = await safe(query<{ name: string | null; reorder_point: number; reorder_qty: number; is_active: number }>(
    "SELECT p.name, r.reorder_point, r.reorder_qty, r.is_active FROM sky_reorder_rules r LEFT JOIN product_list p ON p.id = r.product_id WHERE r.owner_role = ? AND r.owner_id = ? LIMIT 30", [role, id]));
  if (rules.length) sections.push(sec("Re-order rules", [col("p", "Product"), col("pt", "Re-order at", true), col("q", "Order qty", true), col("on", "On")], rules.map((r) => ({ p: r.name ?? "", pt: r.reorder_point, q: r.reorder_qty, on: pill(r.is_active ? "On" : "Off", r.is_active ? "ok" : "muted") })), ""));
  return { stats, sections };
}

/* ── Enquiries & leads ──────────────────────────────────────────────────────────────────────── */
export async function enquiriesPane(role: UserRole, id: number, email: string): Promise<Pane> {
  const sections: TableSection[] = [];
  if (role === "entrepreneur") {
    const e = await safe(query<{ id: number; kind: string; name: string; message: string | null; status: string; created_at: string }>(
      "SELECT id, kind, name, message, status, created_at FROM sky_store_enquiries WHERE owner_id = ? ORDER BY id DESC LIMIT 60", [id]));
    sections.push(sec("Store enquiries received", [col("id", "#"), col("kind", "Type"), col("name", "From"), col("msg", "Message"), col("status", "Status"), col("at", "When")],
      e.map((x) => ({ id: mono(x.id), kind: x.kind, name: x.name, msg: (x.message ?? "").slice(0, 90), status: pill(x.status, tone(x.status)), at: when(x.created_at) })), "None yet.", "Visitor phone and e-mail are not shown here; they belong to the enquiry in the Engine."));
  }
  if (role === "entrepreneur" || role === "network" || role === "vendor" || role === "retailer") {
    const l = await safe(query<{ id: number; platform: string; campaign: string | null; name: string; interest: string | null; status: string; created_at: string }>(
      "SELECT id, platform, campaign, name, interest, status, created_at FROM leadgen_leads WHERE user_role = ? AND user_id = ? ORDER BY id DESC LIMIT 60", [role, id]));
    sections.push(sec("Leads from the lead generator", [col("id", "#"), col("platform", "Source"), col("campaign", "Campaign"), col("name", "Lead"), col("interest", "Interest"), col("status", "Status"), col("at", "When")],
      l.map((x) => ({ id: mono(x.id), platform: x.platform, campaign: x.campaign ?? "", name: x.name, interest: x.interest ?? "", status: pill(x.status, tone(x.status)), at: when(x.created_at) })), "None yet."));
  }
  if (role === "vendor" || role === "retailer") {
    const l = await safe(query<{ id: number; buyer_name: string; requirement: string | null; quantity: string | null; city: string | null; source: string; status: string; created_at: string }>(
      "SELECT id, buyer_name, requirement, quantity, city, source, status, created_at FROM seller_leads WHERE seller_role = ? AND seller_id = ? ORDER BY id DESC LIMIT 60", [role, id]));
    sections.push(sec("Buyer leads", [col("id", "#"), col("buyer", "Buyer"), col("req", "Needs"), col("qty", "Qty"), col("city", "City"), col("src", "Source"), col("status", "Status"), col("at", "When")],
      l.map((x) => ({ id: mono(x.id), buyer: x.buyer_name, req: (x.requirement ?? "").slice(0, 80), qty: x.quantity ?? "", city: x.city ?? "", src: x.source, status: pill(x.status, tone(x.status)), at: when(x.created_at) })), "None yet."));
  }
  if (role === "customer" && email) {
    const e = await safe(query<{ id: number; kind: string; message: string | null; status: string; created_at: string; store: string | null }>(
      "SELECT e.id, e.kind, e.message, e.status, e.created_at, w.title AS store FROM sky_store_enquiries e LEFT JOIN user_websites w ON w.id = e.website_id WHERE LOWER(e.email) = LOWER(?) ORDER BY e.id DESC LIMIT 40", [email]));
    sections.push(sec("Enquiries this shopper sent to stores", [col("id", "#"), col("store", "Store"), col("kind", "Type"), col("msg", "Message"), col("status", "Status"), col("at", "When")],
      e.map((x) => ({ id: mono(x.id), store: x.store ?? "", kind: x.kind, msg: (x.message ?? "").slice(0, 90), status: pill(x.status, tone(x.status)), at: when(x.created_at) })), "None."));
  }
  if (role === "network") {
    const r = await safe(query<{ id: number; kind: string; note: string | null; status: string; created_at: string }>(
      "SELECT id, kind, note, status, created_at FROM mlm_member_requests WHERE member_id = ? ORDER BY id DESC LIMIT 30", [id]));
    sections.push(sec("Account requests (name change, transfer, leave…)", [col("id", "#"), col("kind", "Type"), col("note", "Note"), col("status", "Status"), col("at", "When")],
      r.map((x) => ({ id: mono(x.id), kind: x.kind, note: (x.note ?? "").slice(0, 100), status: pill(x.status, tone(x.status)), at: when(x.created_at) })), "None."));
  }
  if (!sections.length) sections.push(sec("Enquiries & leads", [], [], "This kind of account does not receive enquiries."));
  return { sections };
}

/* ── Chats & messages (recorded business chat) ──────────────────────────────────────────────── */
export type ChatThread = { id: number; other_role: string; other_id: number; context_label: string | null; context_type: string; flags: number; last_message_at: string | null; preview: string | null; status: string; staff_joined: number };
export async function bizThreads(role: UserRole, id: number): Promise<ChatThread[]> {
  const rows = await safe(query<{ id: number; a_role: string; a_id: number; b_role: string; b_id: number; context_label: string | null; context_type: string; flags: number; last_message_at: string | null; last_message_preview: string | null; status: string; staff_joined: number }>(
    "SELECT id, a_role, a_id, b_role, b_id, context_label, context_type, flags, last_message_at, last_message_preview, status, staff_joined FROM biz_threads WHERE (a_role = ? AND a_id = ?) OR (b_role = ? AND b_id = ?) ORDER BY COALESCE(last_message_at, created_at) DESC LIMIT 60",
    [role, id, role, id],
  ));
  return rows.map((r) => {
    const mineA = r.a_role === role && Number(r.a_id) === id;
    return { id: r.id, other_role: mineA ? r.b_role : r.a_role, other_id: Number(mineA ? r.b_id : r.a_id), context_label: r.context_label, context_type: r.context_type, flags: Number(r.flags), last_message_at: r.last_message_at, preview: r.last_message_preview, status: r.status, staff_joined: Number(r.staff_joined) };
  });
}

export type ChatMessageRow = { id: number; sender_role: string; sender_id: number; body: string; flagged: boolean; reason: string | null; has_original: boolean; at: string; read_at: string | null };
export async function bizThreadMessages(role: UserRole, id: number, threadId: number): Promise<{ thread: ChatThread | null; messages: ChatMessageRow[] }> {
  const t = (await bizThreads(role, id)).find((x) => x.id === threadId) ?? null; // only this account's own threads
  if (!t) return { thread: null, messages: [] };
  const rows = await safe(query<{ id: number; sender_role: string; sender_id: number; body: string; original_enc: string | null; flagged: number; flag_reason: string | null; created_at: string; read_at: string | null }>(
    "SELECT id, sender_role, sender_id, body, original_enc, flagged, flag_reason, created_at, read_at FROM biz_messages WHERE thread_id = ? ORDER BY id DESC LIMIT 120", [threadId]));
  return { thread: t, messages: rows.reverse().map((m) => ({ id: m.id, sender_role: m.sender_role, sender_id: Number(m.sender_id), body: m.body, flagged: !!m.flagged, reason: m.flag_reason, has_original: !!m.original_enc && !!m.flagged, at: m.created_at, read_at: m.read_at })) };
}

export async function chatsPane(role: UserRole, id: number): Promise<Pane> {
  const th = await bizThreads(role, id);
  const stats: Stat[] = [{ label: "Recorded conversations", value: String(th.length) }, { label: "With hidden contact details", value: String(th.filter((t) => t.flags > 0).length), tone: th.some((t) => t.flags > 0) ? "warn" : undefined }];
  const sections: TableSection[] = [
    sec("Recorded business chats", [col("open", ""), col("with", "With"), col("about", "About"), col("last", "Last message"), col("when", "When"), col("flags", "Flags")],
      th.map((t) => ({ open: link("Open", `${userHref(role, id, "chats")}${userHref(role, id, "chats").includes("?") ? "&" : "?"}thread=${t.id}`), with: link(`${t.other_role} #${t.other_id}`, userHref(t.other_role, t.other_id)), about: t.context_label ?? t.context_type, last: (t.preview ?? "").slice(0, 70), when: when(t.last_message_at), flags: t.flags ? pill(String(t.flags), "warn") : "" })),
      "No recorded chats.", "Opening a conversation is written to the admin trail. Contact details typed by members are hidden; originals need an extra, audited reveal."),
  ];
  if (role === "entrepreneur") {
    const m = await safe(query<{ id: number; sender: string; body: string; created_at: string; read_at: string | null }>("SELECT id, sender, body, created_at, read_at FROM eb_messages WHERE user_id = ? ORDER BY id DESC LIMIT 40", [id]));
    sections.push(sec("Messages with the Sky team", [col("at", "When"), col("from", "From"), col("body", "Message"), col("seen", "Read")],
      m.map((x) => ({ at: when(x.created_at), from: pill(x.sender === "team" ? "Sky team" : "Member", x.sender === "team" ? "brand" : "muted"), body: x.body.slice(0, 160), seen: x.read_at ? "Yes" : "" })), "None."));
  }
  return { stats, sections };
}

/* ── Support history ────────────────────────────────────────────────────────────────────────── */
export async function supportPane(role: UserRole, id: number): Promise<Pane> {
  const sections: TableSection[] = [];
  const th = await safe(query<{ id: number; topic: string; status: string; team: string; assigned_admin: number | null; created_at: string; last_message_at: string | null; close_tag: string | null }>(
    "SELECT id, topic, status, team, assigned_admin, created_at, last_message_at, close_tag FROM sky_chat_threads WHERE member_role = ? AND member_id = ? ORDER BY id DESC LIMIT 40", [role, id]));
  sections.push(sec("Live chat", [col("id", "#"), col("topic", "Topic"), col("team", "Team"), col("status", "Status"), col("tag", "Outcome"), col("at", "Started"), col("last", "Last message")],
    th.map((t) => ({ id: link(`#${t.id}`, `/admin/support?thread=${t.id}`), topic: t.topic, team: t.team, status: pill(t.status, tone(t.status)), tag: t.close_tag ?? "", at: when(t.created_at), last: when(t.last_message_at) })), "No chats."));
  const rq = await safe(query<{ id: number; kind: string; topic: string; status: string; mode: string; assigned_staff: number | null; due_at: string | null; created_at: string; resolution: string | null }>(
    "SELECT id, kind, topic, status, mode, assigned_staff, due_at, created_at, resolution FROM sky_requests WHERE requester_role = ? AND requester_id = ? ORDER BY id DESC LIMIT 40", [role, id]));
  sections.push(sec("Requests & meetings", [col("id", "#"), col("kind", "Kind"), col("topic", "Topic"), col("status", "Status"), col("due", "Due"), col("res", "Outcome"), col("at", "Asked")],
    rq.map((r) => ({ id: mono(r.id), kind: r.kind, topic: r.topic, status: pill(r.status.replace("_", " "), tone(r.status)), due: when(r.due_at), res: (r.resolution ?? "").slice(0, 60), at: when(r.created_at) })), "None."));
  const cb = await safe(query<{ id: number; topic: string; status: string; preferred_time: string | null; note: string | null; created_at: string }>(
    "SELECT id, topic, status, preferred_time, note, created_at FROM sky_callback_requests WHERE member_role = ? AND member_id = ? ORDER BY id DESC LIMIT 30", [role, id]));
  sections.push(sec("Call-backs", [col("id", "#"), col("topic", "Topic"), col("pref", "Preferred time"), col("note", "Note"), col("status", "Status"), col("at", "Asked")],
    cb.map((c) => ({ id: mono(c.id), topic: c.topic, pref: c.preferred_time ?? "", note: (c.note ?? "").slice(0, 80), status: pill(c.status, tone(c.status)), at: when(c.created_at) })), "None."));
  const sv = await safe(query<{ id: number; kind: string; subject: string; status: string; payment_status: string; created_at: string }>(
    "SELECT id, kind, subject, status, payment_status, created_at FROM sky_service_requests WHERE requester_role = ? AND requester_id = ? ORDER BY id DESC LIMIT 30", [role, id]));
  if (sv.length) sections.push(sec("Service requests", [col("id", "#"), col("kind", "Kind"), col("subject", "Subject"), col("status", "Status"), col("pay", "Payment"), col("at", "Asked")],
    sv.map((s) => ({ id: mono(s.id), kind: s.kind, subject: s.subject, status: pill(s.status.replace("_", " "), tone(s.status)), pay: s.payment_status.replace("_", " "), at: when(s.created_at) })), ""));
  const bk = await safe(query<{ id: number; topic: string | null; status: string; scheduled_at: string | null; platform: string }>(
    "SELECT id, topic, status, scheduled_at, platform FROM consultant_bookings WHERE user_role = ? AND user_id = ? ORDER BY id DESC LIMIT 20", [role, id]));
  if (bk.length) sections.push(sec("Expert bookings", [col("id", "#"), col("topic", "Topic"), col("how", "How"), col("at", "Scheduled"), col("status", "Status")],
    bk.map((b) => ({ id: mono(b.id), topic: b.topic ?? "", how: b.platform, at: when(b.scheduled_at), status: pill(b.status, tone(b.status)) })), ""));
  if (role === "entrepreneur") {
    const m = await safe(query<{ id: number; topic: string; mode: string; status: string; scheduled_at: string | null }>("SELECT id, topic, mode, status, scheduled_at FROM eb_meetings WHERE user_id = ? ORDER BY id DESC LIMIT 20", [id]));
    sections.push(sec("Advisor meetings", [col("id", "#"), col("topic", "Topic"), col("mode", "Mode"), col("at", "Scheduled"), col("status", "Status")],
      m.map((x) => ({ id: mono(x.id), topic: x.topic, mode: x.mode, at: when(x.scheduled_at), status: pill(x.status, tone(x.status)) })), "None."));
  }
  const open = th.filter((t) => t.status !== "closed").length + rq.filter((r) => !["done", "cancelled"].includes(r.status)).length + cb.filter((c) => c.status !== "closed").length;
  return { stats: [{ label: "Open items", value: String(open), tone: open ? "warn" : undefined }, { label: "Chats", value: String(th.length) }, { label: "Requests", value: String(rq.length + cb.length + sv.length) }], sections };
}

/* ── Sessions & views ───────────────────────────────────────────────────────────────────────── */
export async function sessionsPane(role: UserRole, id: number, sessionId?: number): Promise<Pane> {
  const ss = await safe(query<{ id: number; first_seen: string; last_seen: string; device: string; browser: string | null; os: string | null; country: string | null; region: string | null; city: string | null; referrer: string | null; landing: string | null; utm_source: string | null; utm_campaign: string | null; page_count: number; total_ms: number }>(
    "SELECT id, first_seen, last_seen, device, browser, os, country, region, city, referrer, landing, utm_source, utm_campaign, page_count, total_ms FROM sky_sessions WHERE user_role = ? AND user_id = ? ORDER BY id DESC LIMIT 60", [role, id]));
  const agg = await one<{ s: number; p: number; ms: number; d: number }>(
    "SELECT COUNT(*) AS s, COALESCE(SUM(page_count),0) AS p, COALESCE(SUM(total_ms),0) AS ms, COUNT(DISTINCT ip_hash) AS d FROM sky_sessions WHERE user_role = ? AND user_id = ? AND first_seen > NOW() - INTERVAL 30 DAY", [role, id]);
  const devs = await safe(query<{ k: string; n: number }>("SELECT CONCAT(device, ' · ', COALESCE(os,'?'), ' · ', COALESCE(browser,'?')) AS k, COUNT(*) AS n FROM sky_sessions WHERE user_role = ? AND user_id = ? GROUP BY k ORDER BY n DESC LIMIT 8", [role, id]));
  const places = await safe(query<{ k: string; n: number }>("SELECT CONCAT_WS(', ', city, region, country) AS k, COUNT(*) AS n FROM sky_sessions WHERE user_role = ? AND user_id = ? AND (city IS NOT NULL OR region IS NOT NULL OR country IS NOT NULL) GROUP BY k ORDER BY n DESC LIMIT 8", [role, id]));
  const dur = (ms: number) => (ms >= 60000 ? `${Math.round(ms / 60000)} min` : ms ? `${Math.round(ms / 1000)} s` : "");
  const stats: Stat[] = [
    { label: "Sessions (30 days)", value: String(agg?.s ?? 0) }, { label: "Pages viewed (30 days)", value: String(agg?.p ?? 0) }, { label: "Time on site (30 days)", value: dur(Number(agg?.ms ?? 0)) || "—" }, { label: "Networks seen", value: String(agg?.d ?? 0), hint: "distinct hashed IPs" },
  ];
  const sections: TableSection[] = [
    sec("Sessions", [col("open", ""), col("start", "Started"), col("dev", "Device"), col("place", "Place"), col("from", "Came from"), col("landing", "Landed on"), col("pages", "Pages", true), col("time", "Time", true)],
      ss.map((s) => ({
        open: link(s.id === sessionId ? "Showing" : "Pages", `${userHref(role, id, "sessions")}${userHref(role, id, "sessions").includes("?") ? "&" : "?"}session=${s.id}`),
        start: when(s.first_seen), dev: `${s.device} · ${s.os ?? "?"} · ${s.browser ?? "?"}`, place: [s.city, s.region, s.country].filter(Boolean).join(", "),
        from: s.utm_source ? `${s.utm_source}${s.utm_campaign ? ` / ${s.utm_campaign}` : ""}` : s.referrer ?? "direct", landing: s.landing ?? "", pages: s.page_count, time: dur(Number(s.total_ms)),
      })), "No tracked sessions yet. Sessions appear after the member browses the site while tracking is on.", "No IP address is stored — only a salted hash. Visitors with Do-Not-Track are not recorded."),
  ];
  if (sessionId) {
    const pv = await safe(query<{ viewed_at: string; path: string; entity_type: string | null; entity_id: string | null; duration_ms: number }>(
      "SELECT v.viewed_at, v.path, v.entity_type, v.entity_id, v.duration_ms FROM sky_page_views v JOIN sky_sessions s ON s.id = v.session_id WHERE v.session_id = ? AND s.user_role = ? AND s.user_id = ? ORDER BY v.id LIMIT 300", [sessionId, role, id]));
    sections.push(sec(`Pages in session #${sessionId}`, [col("at", "Time"), col("path", "Page"), col("ent", "About"), col("dur", "Stayed", true)],
      pv.map((v) => ({ at: when(v.viewed_at).slice(11), path: mono(v.path), ent: v.entity_type ? `${v.entity_type} ${v.entity_id ?? ""}` : "", dur: dur(Number(v.duration_ms)) })), "No pages."));
  }
  const top = await safe(query<{ path: string; n: number; ms: number }>("SELECT path, COUNT(*) AS n, COALESCE(SUM(duration_ms),0) AS ms FROM sky_page_views WHERE user_role = ? AND user_id = ? GROUP BY path ORDER BY n DESC LIMIT 12", [role, id]));
  sections.push(sec("Most visited pages", [col("path", "Page"), col("n", "Views", true), col("t", "Total time", true)], top.map((t) => ({ path: mono(t.path), n: t.n, t: dur(Number(t.ms)) })), "Nothing yet."));
  if (devs.length || places.length)
    sections.push(sec("Devices & places", [col("k", "Device / place"), col("n", "Sessions", true)], [...devs.map((d) => ({ k: d.k, n: d.n })), ...places.map((d) => ({ k: `📍 ${d.k}`, n: d.n }))], ""));
  return { stats, sections };
}

/* ── Documents ──────────────────────────────────────────────────────────────────────────────── */
export async function documentsPane(role: UserRole, id: number): Promise<Pane> {
  const sections: TableSection[] = [];
  if (role === "entrepreneur") {
    const d = await safe(query<{ id: number; name: string; registration_number: string | null; document_path: string | null; status: string; submitted_at: string; notes: string | null }>(
      "SELECT r.id, t.name, r.registration_number, r.document_path, r.status, r.submitted_at, r.notes FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id WHERE r.user_id = ? ORDER BY r.id DESC", [id]));
    sections.push(sec("Business documents", [col("id", "#"), col("name", "Document"), col("no", "Number"), col("file", "File"), col("status", "Status"), col("at", "Submitted"), col("notes", "Staff note")],
      d.map((x) => ({ id: mono(x.id), name: x.name, no: x.registration_number ? mono(maskTail(x.registration_number)) : "", file: x.document_path ? { t: "reveal", href: `doc:user_registrations:${x.id}` } : "", status: pill(x.status, tone(x.status)), at: when(x.submitted_at), notes: (x.notes ?? "").slice(0, 70) })), "No documents submitted."));
  }
  if (role === "vendor" || role === "retailer") {
    const d = await safe(query<{ id: number; doc_type: string; doc_number: string | null; file_path: string | null; status: string; expires_on: string | null; created_at: string }>(
      "SELECT id, doc_type, doc_number, file_path, status, expires_on, created_at FROM seller_documents WHERE seller_role = ? AND seller_id = ? ORDER BY id DESC", [role, id]));
    sections.push(sec("Compliance documents", [col("id", "#"), col("type", "Document"), col("no", "Number"), col("file", "File"), col("status", "Status"), col("exp", "Expires"), col("at", "Added")],
      d.map((x) => ({ id: mono(x.id), type: x.doc_type, no: x.doc_number ? mono(maskTail(x.doc_number)) : "", file: x.file_path ? { t: "reveal", href: `doc:seller_documents:${x.id}` } : "", status: pill(x.status, tone(x.status)), exp: x.expires_on ?? "", at: when(x.created_at) })), "No documents."));
  }
  if (role === "franchise") {
    const r = await one<Record<string, unknown>>("SELECT franchise_agreement_number, franchise_agreement_date, agreement_valid_until, business_license_number, fssai_license_number, trade_license_number, verification_date, verified_by FROM f_distributor_list WHERE id = ?", [id]);
    const rows: TableSection["rows"] = [];
    if (r) for (const [k, label] of [["franchise_agreement_number", "Franchise agreement"], ["business_license_number", "Business licence"], ["fssai_license_number", "FSSAI licence"], ["trade_license_number", "Trade licence"]] as const) if (r[k]) rows.push({ type: label, no: mono(maskTail(String(r[k]))), extra: k === "franchise_agreement_number" ? `valid until ${r.agreement_valid_until ?? "—"}` : "" });
    sections.push(sec("Agreements & licences", [col("type", "Document"), col("no", "Number"), col("extra", "Detail")], rows, "None recorded."));
  }
  if (role === "network") {
    const r = await one<{ is_kyc_verified: number; pan_number: string | null; aadhaar_number: string | null; pan_image: string | null; aadhaar_image: string | null }>("SELECT is_kyc_verified, pan_number, aadhaar_number, pan_image, aadhaar_image FROM m_vendor_list WHERE id = ?", [id]);
    sections.push(sec("KYC", [col("type", "Item"), col("have", "On file"), col("state", "Status")], r ? [
      { type: "PAN", have: r.pan_number ? "Number" + (r.pan_image ? " + image" : "") : "—", state: pill(r.is_kyc_verified ? "Verified" : "Not verified", r.is_kyc_verified ? "ok" : "warn") },
      { type: "Aadhaar", have: r.aadhaar_number ? "Number" + (r.aadhaar_image ? " + image" : "") : "—", state: "" },
    ] : [], "None.", "Use Profile & KYC to reveal the values (audited)."));
  }
  if (!sections.length) sections.push(sec("Documents", [], [], "No documents for this kind of account."));
  return { sections };
}
const maskTail = (s: string) => (s.length <= 4 ? "••••" : `${"•".repeat(s.length - 4)}${s.slice(-4)}`);

/* ── Wallet & network position ──────────────────────────────────────────────────────────────── */
export async function walletPane(role: UserRole, id: number): Promise<Pane> {
  const sections: TableSection[] = [];
  let stats: Stat[] = [];
  if (role === "network") {
    const w = await one<{ balance: number; total_earned: number; withdrawn: number }>("SELECT balance, total_earned, withdrawn FROM mlm_wallets WHERE member_id = ?", [id]);
    const n = await one<{ sponsor_member_id: number | null; parent_member_id: number | null; position: string | null; depth: number; state: string | null; city: string | null; status: string; joined_at: string }>(
      "SELECT sponsor_member_id, parent_member_id, position, depth, state, city, status, joined_at FROM mlm_nodes WHERE member_id = ?", [id]);
    const m = await one<{ total_left_count: number; total_right_count: number; direct_referrals: number; rank_name: string | null }>("SELECT total_left_count, total_right_count, direct_referrals, rank_name FROM m_vendor_list WHERE id = ?", [id]);
    stats = [
      { label: "Wallet balance", value: inr(w?.balance ?? 0), tone: "ok" }, { label: "Total earned", value: inr(w?.total_earned ?? 0) }, { label: "Withdrawn", value: inr(w?.withdrawn ?? 0) },
      { label: "Team (left / right)", value: `${m?.total_left_count ?? 0} / ${m?.total_right_count ?? 0}`, hint: `${m?.direct_referrals ?? 0} direct · ${m?.rank_name ?? "no rank"}` },
    ];
    const kids = await safe(query<{ member_id: number; name: string; position: string | null; joined_at: string }>(
      "SELECT n.member_id, m.name, n.position, n.joined_at FROM mlm_nodes n JOIN m_vendor_list m ON m.id = n.member_id WHERE n.sponsor_member_id = ? ORDER BY n.joined_at DESC LIMIT 40", [id]));
    sections.push(sec("Position in the binary tree", [col("k", "Item"), col("v", "Value")], n ? [
      { k: "Sponsor", v: n.sponsor_member_id ? link(`Member #${n.sponsor_member_id}`, userHref("network", n.sponsor_member_id)) : "— (root)" },
      { k: "Placed under", v: n.parent_member_id ? link(`Member #${n.parent_member_id} (${n.position === "L" ? "left" : "right"})`, userHref("network", n.parent_member_id)) : "—" },
      { k: "Depth", v: String(n.depth) }, { k: "Place", v: [n.city, n.state].filter(Boolean).join(", ") }, { k: "Status", v: pill(n.status, n.status === "active" ? "ok" : "warn") }, { k: "Joined", v: when(n.joined_at) },
    ] : [], "Not placed in the tree."));
    sections.push(sec("Directly sponsored", [col("who", "Member"), col("side", "Side"), col("at", "Joined")], kids.map((k) => ({ who: link(`${k.name} (#${k.member_id})`, userHref("network", k.member_id)), side: k.position ?? "", at: when(k.joined_at) })), "No direct members yet."));
    const led = await safe(query<{ id: number; kind: string; leg: string | null; amount: number; note: string | null; created_at: string }>(
      "SELECT id, kind, leg, amount, note, created_at FROM mlm_ledger WHERE member_id = ? ORDER BY id DESC LIMIT 60", [id]));
    sections.push(sec("Wallet ledger", [col("at", "When"), col("kind", "Entry"), col("leg", "Leg"), col("amt", "Amount", true), col("note", "Note")], led.map((l) => ({ at: when(l.created_at), kind: l.kind.replace("_", " "), leg: l.leg ?? "", amt: inr(l.amount), note: l.note ?? "" })), "No entries.", "Staff adjustments appear here as “adjustment” with the reason."));
  } else if (role === "vendor") {
    const v = await one<{ wallet: number; total_pairs: number; left_count: number; right_count: number }>("SELECT wallet, total_pairs, left_count, right_count FROM vendor_list WHERE id = ?", [id]);
    stats = [{ label: "Legacy wallet", value: inr(v?.wallet ?? 0) }];
    sections.push(sec("Wallet", [], [], "The legacy vendor wallet is read-only. It is shown for reference."));
  } else {
    sections.push(sec("Wallet", [], [], "This kind of account has no wallet or network position."));
  }
  const adj = await safe(query<{ id: number; amount: number; reason: string; staff_id: number; created_at: string }>(
    "SELECT id, amount, reason, staff_id, created_at FROM sky_wallet_adjustments WHERE user_role = ? AND user_id = ? ORDER BY id DESC LIMIT 30", [role, id]));
  if (adj.length) sections.push(sec("Wallet adjustments made by staff", [col("at", "When"), col("amt", "Amount", true), col("reason", "Reason"), col("by", "Staff")], adj.map((a) => ({ at: when(a.created_at), amt: (a.amount > 0 ? "+" : "") + inr(a.amount), reason: a.reason, by: `#${a.staff_id}` })), ""));
  return { stats, sections };
}

/* ── Funding & loans ────────────────────────────────────────────────────────────────────────── */
export async function fundingPane(role: UserRole, id: number): Promise<Pane> {
  const apps = await safe(query<{ id: number; ref: string; amount_requested: number; amount_allotted: number | null; purpose: string | null; status: string; eligibility: string; created_at: string; pan_masked: string | null }>(
    "SELECT id, ref, amount_requested, amount_allotted, purpose, status, eligibility, created_at, pan_masked FROM sky_loan_applications WHERE member_role = ? AND member_id = ? ORDER BY id DESC LIMIT 20", [role, id]));
  const sections: TableSection[] = [sec("Loan applications", [col("ref", "Ref"), col("amt", "Asked", true), col("got", "Allotted", true), col("purpose", "Purpose"), col("elig", "Eligibility"), col("status", "Status"), col("at", "Applied")],
    apps.map((a) => ({ ref: link(a.ref, `/admin/lender-desk?q=${a.ref}`), amt: inr(a.amount_requested), got: a.amount_allotted ? inr(a.amount_allotted) : "", purpose: a.purpose ?? "", elig: a.eligibility, status: pill(a.status.replace(/_/g, " "), tone(a.status)), at: when(a.created_at) })), "No loan applications.", "ID numbers on loan files stay encrypted — open the Lender desk to review them.")];
  if (apps.length) {
    const ev = await safe(query<{ application_id: number; actor_name: string | null; event: string; detail: string | null; created_at: string }>(
      "SELECT application_id, actor_name, event, detail, created_at FROM sky_loan_events WHERE application_id IN (?) ORDER BY id DESC LIMIT 30", [apps.map((a) => a.id)]));
    sections.push(sec("Loan activity", [col("at", "When"), col("app", "Application"), col("event", "Event"), col("detail", "Detail"), col("by", "By")], ev.map((e) => ({ at: when(e.created_at), app: `#${e.application_id}`, event: e.event.replace(/_/g, " "), detail: (e.detail ?? "").slice(0, 80), by: e.actor_name ?? "" })), ""));
  }
  if (role === "entrepreneur") {
    const f = await safe(query<{ id: number; name: string | null; amount: number; tenure: number | null; status: string; applied_at: string }>(
      "SELECT u.id, CONCAT_WS(' · ', o.bank_name, o.plan_name) AS name, u.amount, u.tenure, u.status, u.applied_at FROM user_funding u LEFT JOIN funding_options o ON o.id = u.funding_option_id WHERE u.user_id = ? ORDER BY u.id DESC LIMIT 20", [id]));
    sections.push(sec("Earlier funding enquiries", [col("o", "Option"), col("amt", "Amount", true), col("t", "Tenure (months)", true), col("s", "Status"), col("at", "Applied")], f.map((x) => ({ o: x.name ?? "", amt: inr(x.amount), t: x.tenure ?? "", s: pill(x.status, tone(x.status)), at: when(x.applied_at) })), "None."));
  }
  return { stats: [{ label: "Applications", value: String(apps.length) }, { label: "Open", value: String(apps.filter((a) => !["closed", "rejected", "disbursed"].includes(a.status)).length) }], sections };
}

/* ── Webinars, courses ──────────────────────────────────────────────────────────────────────── */
export async function learningPane(role: UserRole, id: number): Promise<Pane> {
  const c = await safe(query<{ id: number; title: string; kind: string; status: string; price: number | null; paid_at: string | null; created_at: string; completed_at: string | null; cert: string | null }>(
    `SELECT e.id, t.title, t.kind, e.status, e.price, e.paid_at, e.created_at, e.completed_at, (SELECT code FROM course_certificates WHERE enrollment_id = e.id LIMIT 1) AS cert
     FROM course_enrollments e JOIN tutorials t ON t.id = e.tutorial_id WHERE e.user_role = ? AND e.user_id = ? ORDER BY e.id DESC LIMIT 60`, [role, id]));
  const w = await safe(query<{ id: number; title: string; starts_at: string | null; status: string; attended: number; pay_status: string; amount: number | null; city: string | null; slug: string | null }>(
    `SELECT r.id, w.title, w.starts_at, r.status, r.attended, r.pay_status, r.amount, w.city, w.slug FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id WHERE r.user_role = ? AND r.user_id = ? ORDER BY r.id DESC LIMIT 60`, [role, id]));
  return {
    stats: [{ label: "Courses & degrees", value: String(c.length), hint: `${c.filter((x) => x.status === "completed").length} completed` }, { label: "Webinars", value: String(w.length), hint: `${w.filter((x) => Number(x.attended) === 1).length} attended` }],
    sections: [
      sec("Courses & degrees", [col("t", "Title"), col("k", "Type"), col("s", "Status"), col("p", "Paid", true), col("c", "Certificate"), col("at", "Enrolled")],
        c.map((x) => ({ t: x.title, k: x.kind, s: pill(x.status.replace("_", " "), tone(x.status)), p: x.price ? inr(x.price) : "Free", c: x.cert ? link(x.cert, `/learn/verify/${x.cert}`) : "", at: when(x.created_at) })), "No enrolments."),
      sec("Webinars & events", [col("t", "Event"), col("when", "Starts"), col("city", "City"), col("s", "Registration"), col("a", "Attended"), col("p", "Payment")],
        w.map((x) => ({ t: x.slug ? link(x.title, `/webinars/${x.slug}`) : x.title, when: when(x.starts_at), city: x.city ?? "", s: pill(x.status, tone(x.status)), a: Number(x.attended) ? "Yes" : "", p: x.pay_status === "free" ? "Free" : `${x.pay_status}${x.amount ? ` · ${inr(x.amount)}` : ""}` })), "No webinar registrations."),
    ],
  };
}

/* ── Notifications sent to this person ──────────────────────────────────────────────────────── */
export async function notificationsPane(role: UserRole, id: number): Promise<Pane> {
  const n = await safe(query<{ id: number; topic: string; title: string; body: string; push_status: string; read_at: string | null; created_at: string }>(
    "SELECT id, topic, title, body, push_status, read_at, created_at FROM sky_notifications WHERE user_role = ? AND user_id = ? ORDER BY id DESC LIMIT 100", [role, id]));
  const dev = await one<{ n: number }>("SELECT COUNT(*) AS n FROM app_devices WHERE user_role = ? AND user_id = ? AND enabled = 1", [role, id]).catch(() => null);
  const sections = [sec("Notifications", [col("at", "Sent"), col("topic", "Topic"), col("title", "Title"), col("body", "Message"), col("push", "Push"), col("read", "Read")],
    n.map((x) => ({ at: when(x.created_at), topic: x.topic, title: x.title, body: x.body.slice(0, 100), push: pill(x.push_status, x.push_status === "sent" ? "ok" : x.push_status === "failed" ? "sale" : "muted"), read: x.read_at ? when(x.read_at) : "" })), "Nothing sent yet.")];
  if (role === "vendor" || role === "retailer") {
    const s = await safe(query<{ kind: string; title: string; read_at: string | null; created_at: string }>("SELECT kind, title, read_at, created_at FROM seller_notifications WHERE seller_role = ? AND seller_id = ? ORDER BY id DESC LIMIT 40", [role, id]));
    sections.push(sec("Seller Hub alerts", [col("at", "When"), col("kind", "Kind"), col("title", "Title"), col("read", "Read")], s.map((x) => ({ at: when(x.created_at), kind: x.kind, title: x.title, read: x.read_at ? "Yes" : "" })), "None."));
  }
  return { stats: [{ label: "Unread", value: String(n.filter((x) => !x.read_at).length) }, { label: "Phones registered for push", value: String(dev?.n ?? 0) }], sections };
}

/* ── Admin trail ────────────────────────────────────────────────────────────────────────────── */
export async function auditPane(role: UserRole, id: number): Promise<Pane> {
  const log = await safe(query<{ id: number; staff_id: number; staff_name: string; action: string; field: string | null; reason: string | null; created_at: string; ip: string | null }>(
    "SELECT id, staff_id, staff_name, action, field, reason, created_at, ip FROM sky_user_admin_log WHERE target_role = ? AND target_id = ? ORDER BY id DESC LIMIT 200", [role, id]));
  const sections = [sec("Everything staff did on this account", [col("at", "When"), col("who", "Staff"), col("action", "Action"), col("field", "Detail"), col("reason", "Reason"), col("ip", "From")],
    log.map((l) => ({ at: when(l.created_at), who: l.staff_name, action: pill(l.action.replace("_", " "), ["reveal", "view_chat", "export", "anonymise"].includes(l.action) ? "warn" : "brand"), field: l.field ?? "", reason: l.reason ?? "", ip: mono(l.ip ?? "") })), "No admin actions yet.",
    "Reveals, chat views, exports and every change are written here and cannot be removed from this page.")];
  if (role === "admin") {
    const by = await safe(query<{ at: string; action: string; target_role: string; target_id: number; field: string | null }>(
      "SELECT created_at AS at, action, target_role, target_id, field FROM sky_user_admin_log WHERE staff_id = ? ORDER BY id DESC LIMIT 100", [id]));
    sections.push(sec("Actions this staff member took", [col("at", "When"), col("action", "Action"), col("who", "On"), col("field", "Detail")], by.map((l) => ({ at: when(l.at), action: l.action.replace("_", " "), who: link(`${l.target_role} #${l.target_id}`, userHref(l.target_role, l.target_id)), field: l.field ?? "" })), "None."));
  }
  return { sections };
}

/* ── Overview helpers ───────────────────────────────────────────────────────────────────────── */
export type Note = { id: number; kind: "note" | "tag"; body: string; pinned: boolean; staff_name: string; created_at: string };
export async function listNotes(role: UserRole, id: number): Promise<Note[]> {
  const r = await safe(query<{ id: number; kind: "note" | "tag"; body: string; pinned: number; staff_name: string; created_at: string }>(
    "SELECT id, kind, body, pinned, staff_name, created_at FROM sky_user_notes WHERE user_role = ? AND user_id = ? ORDER BY pinned DESC, id DESC LIMIT 100", [role, id]));
  return r.map((n) => ({ ...n, pinned: !!n.pinned }));
}

/** Other accounts that share this person's e-mail or mobile (likely duplicates) — shown with a "record as duplicate" action. */
export async function findRelated(role: UserRole, id: number, email: string, mobile: string): Promise<{ role: UserRole; id: number; name: string; why: string; merged: boolean }[]> {
  const out: { role: UserRole; id: number; name: string; why: string; merged: boolean }[] = [];
  const digits = mobile.replace(/\D/g, "").slice(-10);
  await Promise.all((Object.keys(ROLE_DEFS) as UserRole[]).map(async (r) => {
    if (r === "admin") return;
    const d = ROLE_DEFS[r];
    const conds: string[] = [];
    const params: unknown[] = [];
    if (email) (conds.push(`LOWER(${d.email}) = LOWER(?)`), params.push(email));
    if (digits.length === 10) (conds.push(`RIGHT(REPLACE(REPLACE(REPLACE(${d.mobile}, ' ', ''), '-', ''), '+', ''), 10) = ?`), params.push(digits));
    if (!conds.length) return;
    const rows = await safe(query<{ id: number; name: string; e: string; m: string }>(`SELECT id, ${d.name} AS name, ${d.email} AS e, ${d.mobile} AS m FROM ${d.table} WHERE (${conds.join(" OR ")}) ${r === role ? "AND id <> ?" : ""} LIMIT 6`, r === role ? [...params, id] : params));
    for (const x of rows) out.push({ role: r, id: Number(x.id), name: x.name, why: [email && x.e?.toLowerCase() === email.toLowerCase() ? "same e-mail" : "", digits.length === 10 && String(x.m).replace(/\D/g, "").endsWith(digits) ? "same mobile" : ""].filter(Boolean).join(" + "), merged: false });
  }));
  if (out.length) {
    const m = await safe(query<{ duplicate_role: string; duplicate_id: number }>("SELECT duplicate_role, duplicate_id FROM sky_user_merges WHERE primary_role = ? AND primary_id = ? OR (duplicate_role = ? AND duplicate_id = ?)", [role, id, role, id]));
    for (const o of out) o.merged = m.some((x) => x.duplicate_role === o.role && Number(x.duplicate_id) === o.id);
  }
  return out;
}

export async function overviewStats(role: UserRole, id: number): Promise<Stat[]> {
  const stats: Stat[] = [];
  if (role === "customer") {
    const o = await one<{ n: number; s: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status NOT IN (5,6) THEN total_amount END),0) AS s FROM order_list WHERE client_id = ? AND user_type = 'customer'", [id]);
    stats.push({ label: "Orders", value: String(o?.n ?? 0) }, { label: "Spent", value: inr(o?.s ?? 0) });
  } else if (OWNER_COLUMN[role]) {
    const oc = OWNER_COLUMN[role]!;
    const o = await one<{ n: number; s: number }>(`SELECT COUNT(DISTINCT o.id) AS n, COALESCE(SUM(CASE WHEN o.status NOT IN (5,6) THEN oi.total END),0) AS s FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id WHERE p.${oc} = ?`, [id]);
    const p = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM product_list WHERE ${oc} = ? AND delete_flag = 0`, [id]);
    stats.push({ label: "Orders received", value: String(o?.n ?? 0) }, { label: "Sales value", value: inr(o?.s ?? 0) }, { label: "Products", value: String(p?.n ?? 0) });
  } else if (role === "network") {
    const w = await one<{ balance: number }>("SELECT balance FROM mlm_wallets WHERE member_id = ?", [id]);
    stats.push({ label: "Wallet", value: inr(w?.balance ?? 0) });
  }
  const s = await one<{ n: number; last: string | null }>("SELECT COUNT(*) AS n, MAX(last_seen) AS last FROM sky_sessions WHERE user_role = ? AND user_id = ? AND first_seen > NOW() - INTERVAL 30 DAY", [role, id]);
  stats.push({ label: "Sessions (30 days)", value: String(s?.n ?? 0), hint: s?.last ? `last ${when(s.last)}` : "none tracked" });
  const open = await one<{ n: number }>(
    "SELECT (SELECT COUNT(*) FROM sky_chat_threads WHERE member_role = ? AND member_id = ? AND status <> 'closed') + (SELECT COUNT(*) FROM sky_requests WHERE requester_role = ? AND requester_id = ? AND status NOT IN ('done','cancelled')) + (SELECT COUNT(*) FROM sky_callback_requests WHERE member_role = ? AND member_id = ? AND status <> 'closed') AS n",
    [role, id, role, id, role, id]).catch(() => null);
  stats.push({ label: "Open support items", value: String(open?.n ?? 0), tone: open?.n ? "warn" : undefined });
  return stats;
}
