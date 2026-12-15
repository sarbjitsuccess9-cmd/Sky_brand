import "server-only";
import { one, query } from "@/lib/db";
import { statusLabel } from "@/features/orders/status";
import { partyInfo, partyKey } from "@/features/privacy/parties";
import { notifyStaff, notifyTemplate } from "./notify";
import { markThreadNotificationRead } from "./queries";
import { inboxPath, type NotifyTopic } from "./types";

/**
 * Named platform events → notify(). Each helper looks up what it needs, is safe to call from any action (never throws) and is a
 * one-liner at the call site. Wording lives in templates.ts. Docs: docs/modules/notifications.md (list of call sites).
 */
const safe = async (fn: () => Promise<void>) => {
  try {
    await fn();
  } catch (e) {
    console.error("[notify] event failed:", (e as Error).message);
  }
};
const inr = (n: number) => Math.round(Number(n) || 0).toLocaleString("en-IN");
const clip = (s: string | null | undefined, n = 140) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** A member's home path (used as the fallback link). */
export const homeOf = (role: string) => (role === "entrepreneur" ? "/engine" : role === "vendor" || role === "retailer" ? "/seller" : role === "network" ? "/network" : role === "franchise" ? "/franchise" : role === "pro" ? "/pro" : role === "admin" ? "/admin" : "/account");

/* ── Orders ───────────────────────────────────────────────────────────────────────────── */
type OrderRow = { id: number; code: string; client_id: number | null; user_type: string | null; total_amount: number; tracking_id: string | null; delivery_address: string | null };
const ORDER_STATUS_KEY: Record<number, string> = { 1: "order.confirmed", 2: "order.packed", 3: "order.shipped", 4: "order.delivered", 5: "order.cancelled", 6: "order.returned" };

/** Customer places an order → the customer gets a receipt line, every seller / business with items in it gets "New order". */
export const notifyOrderPlaced = (orderId: number) =>
  safe(async () => {
    const o = await one<OrderRow>("SELECT id, code, client_id, user_type, total_amount, tracking_id, delivery_address FROM order_list WHERE id = ?", [orderId]);
    if (!o) return;
    if (o.client_id && (o.user_type ?? "customer") === "customer") await notifyTemplate("order.placed", { role: "customer", id: o.client_id }, { code: o.code, total: inr(o.total_amount) }, { kind: "order" });
    const items = await query<{ quantity: number; total: number; eb: number | null; v: number | null; b: number | null }>(
      "SELECT oi.quantity, oi.total, p.eb_vendor_id AS eb, p.vendor_id AS v, p.b_vendor_id AS b FROM order_items oi LEFT JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = ?",
      [orderId],
    );
    const groups = new Map<string, { role: string; id: number; qty: number; amount: number }>();
    for (const i of items) {
      const owner = Number(i.eb) > 0 ? { role: "entrepreneur", id: Number(i.eb) } : Number(i.v) > 0 ? { role: "vendor", id: Number(i.v) } : Number(i.b) > 0 ? { role: "retailer", id: Number(i.b) } : null;
      if (!owner) continue;
      const k = `${owner.role}:${owner.id}`;
      const g = groups.get(k) ?? { ...owner, qty: 0, amount: 0 };
      g.qty += Number(i.quantity) || 0;
      g.amount += Number(i.total) || 0;
      groups.set(k, g);
    }
    const place = clip((o.delivery_address ?? "").split(",").slice(-3, -1).join(",").trim() || "your customer", 40);
    for (const g of groups.values()) {
      const link = g.role === "entrepreneur" ? `/engine/orders/${o.code}` : `/seller/orders/${o.code}`;
      await notifyTemplate("order.new_seller", { role: g.role, id: g.id }, { code: o.code, items: g.qty, plural: g.qty === 1 ? "" : "s", amount: inr(g.amount), place, link }, { kind: "order" });
    }
  });

/** Order status moved (admin, Engine or Seller Hub) → the customer is told. */
export const notifyOrderStatus = (orderId: number, status: number) =>
  safe(async () => {
    const key = ORDER_STATUS_KEY[status];
    if (!key) return;
    const o = await one<OrderRow>("SELECT id, code, client_id, user_type, total_amount, tracking_id, delivery_address FROM order_list WHERE id = ?", [orderId]);
    if (!o?.client_id || (o.user_type ?? "customer") !== "customer") return;
    await notifyTemplate(key, { role: "customer", id: o.client_id }, { code: o.code, tracking_line: o.tracking_id ? ` Tracking no. ${o.tracking_id}.` : "" }, { kind: "order", dedupe: `order:${o.code}:${status}`, once: true });
  });

/* ── Payments ─────────────────────────────────────────────────────────────────────────── */
type PayRow = { id: number; purpose: string; payer_role: string; payer_id: number; description: string; total: number };
const payLink = (p: PayRow) => (p.payer_role === "entrepreneur" ? "/engine/billing" : homeOf(p.payer_role));

export const notifyPaymentSuccess = (paymentId: number) =>
  safe(async () => {
    const p = await one<PayRow>("SELECT id, purpose, payer_role, payer_id, description, total FROM sky_payments WHERE id = ?", [paymentId]);
    if (!p) return;
    await notifyTemplate("payment.success", { role: p.payer_role, id: p.payer_id }, { amount: inr(p.total), what: clip(p.description, 80) || p.purpose.replace(/_/g, " "), link: payLink(p) }, { kind: "payment", dedupe: `pay:${p.id}:ok`, once: true });
  });
export const notifyPaymentFailed = (paymentId: number) =>
  safe(async () => {
    const p = await one<PayRow>("SELECT id, purpose, payer_role, payer_id, description, total FROM sky_payments WHERE id = ?", [paymentId]);
    if (!p) return;
    await notifyTemplate("payment.failed", { role: p.payer_role, id: p.payer_id }, { amount: inr(p.total), what: clip(p.description, 80) || p.purpose.replace(/_/g, " "), link: payLink(p) }, { kind: "payment", importance: "high", dedupe: `pay:${p.id}:failed`, once: true });
  });
/** Shop order paid online (Razorpay checkout verified). */
export const notifyOrderPaid = (orderId: number) =>
  safe(async () => {
    const o = await one<OrderRow>("SELECT id, code, client_id, user_type, total_amount, tracking_id, delivery_address FROM order_list WHERE id = ?", [orderId]);
    if (!o?.client_id) return;
    await notifyTemplate("payment.success", { role: "customer", id: o.client_id }, { amount: inr(o.total_amount), what: `order ${o.code}`, link: `/account/orders/${o.code}` }, { kind: "payment", dedupe: `order:${o.code}:paid`, once: true });
  });
/** Offline payment waiting for the team to confirm. */
export const notifyStaffOfflinePayment = (paymentId: number) =>
  safe(async () => {
    const p = await one<PayRow>("SELECT id, purpose, payer_role, payer_id, description, total FROM sky_payments WHERE id = ?", [paymentId]);
    if (!p) return;
    await notifyStaff({ topic: "payments", title: "Offline payment to confirm", body: `₹${inr(p.total)} · ${clip(p.description, 80)}`, link: "/admin/support?view=payments", kind: "payment", dedupe: `staff:offline:${p.id}`, once: true });
  });

/* ── Support & chat ───────────────────────────────────────────────────────────────────── */
const helpLink = (role: string) => (role === "entrepreneur" ? "/engine/help" : role === "vendor" || role === "retailer" ? "/seller/help" : "/support#chat");

/** Staff answered a live-chat thread. Burst of replies collapses into one unread row. */
export const notifySupportReply = (threadId: number, body: string) =>
  safe(async () => {
    const t = await one<{ member_role: string | null; member_id: number | null }>("SELECT member_role, member_id FROM sky_chat_threads WHERE id = ?", [threadId]);
    if (!t?.member_role || !t.member_id) return; // guests have no inbox
    await notifyTemplate("support.reply", { role: t.member_role, id: t.member_id }, { preview: clip(body), link: helpLink(t.member_role) }, { kind: "support", dedupe: `chat:s${threadId}` });
  });
/** A member started a chat nobody has picked yet — tell the team (collapses while unread). */
export const notifyStaffNewChat = (threadId: number) =>
  safe(async () => {
    const t = await one<{ name: string; topic: string }>("SELECT name, topic FROM sky_chat_threads WHERE id = ?", [threadId]);
    if (!t) return;
    await notifyStaff({ topic: "support", title: "New live chat waiting", body: `${clip(t.name, 40)} · ${t.topic.replace(/[_-]/g, " ")}`, link: "/admin/support", kind: "support", dedupe: "staff:newchat" });
  });
/** Staff wrote to an entrepreneur in Team & chat. */
export const notifyTeamMessage = (userId: number, body: string) =>
  safe(async () => {
    await notifyTemplate("support.team_message", { role: "entrepreneur", id: userId }, { preview: clip(body) }, { kind: "support", dedupe: "chat:team" });
  });

/** A message in the recorded business chat → the other side(s). `text` must be the REDACTED body (never the original). */
export const notifyChatMessage = (threadId: number, sender: { role: string; id: number }, text: string) =>
  safe(async () => {
    const t = await one<{ a_role: string; a_id: number; b_role: string; b_id: number }>("SELECT a_role, a_id, b_role, b_id FROM biz_threads WHERE id = ?", [threadId]);
    if (!t) return;
    const sides = [{ role: t.a_role, id: Number(t.a_id) }, { role: t.b_role, id: Number(t.b_id) }];
    const staff = sender.role === "admin";
    const info = await partyInfo([sender, ...sides]);
    const from = staff ? "Sky team" : info.get(partyKey(sender.role, sender.id))?.name ?? "a Sky member";
    for (const to of sides) {
      if (!staff && to.role === sender.role && to.id === sender.id) continue;
      const muted = await one<{ muted: number }>("SELECT muted FROM biz_thread_members WHERE thread_id = ? AND party_role = ? AND party_id = ?", [threadId, to.role, to.id]);
      if (muted?.muted) continue;
      await notifyTemplate("chat.message", to, { from, preview: clip(text) || "Sent an attachment", link: `${inboxPath(to.role)}?tab=chats&t=${threadId}` }, { kind: "chat", dedupe: `biz:${threadId}` });
    }
  });

/* ── Business events ──────────────────────────────────────────────────────────────────── */
export const notifyEnquiry = (ownerId: number, name: string, kindLabel: string, message: string | null) =>
  safe(async () => {
    await notifyTemplate("enquiry.received", { role: "entrepreneur", id: ownerId }, { name: clip(name, 40), what: `${kindLabel}${message ? ` — ${clip(message, 100)}` : ""}`, link: "/engine/enquiries" }, { kind: "lead" });
  });

export const notifyDocumentStatus = (userId: number, doc: string, verb: string, detail: string) =>
  safe(async () => {
    await notifyTemplate("document.status", { role: "entrepreneur", id: userId }, { doc, verb, detail: clip(detail, 200) }, { kind: "document" });
  });

/** A review was posted for a target → its owner hears about it (businesses only; products go to the product's owner). */
export const notifyReview = (target: { type: string; id: number; role?: string }, rating: number, title: string | null, body: string, published: boolean) =>
  safe(async () => {
    if (!published) return;
    let owner: { role: string; id: number } | null = null;
    let link = "";
    if (target.type === "business" && target.role) {
      owner = { role: target.role, id: target.id };
      link = target.role === "entrepreneur" ? "/engine/promote" : "/seller/reviews";
    } else if (target.type === "product") {
      const p = await one<{ eb: number | null; v: number | null; b: number | null }>("SELECT eb_vendor_id AS eb, vendor_id AS v, b_vendor_id AS b FROM product_list WHERE id = ?", [target.id]);
      if (p) {
        if (Number(p.eb) > 0) { owner = { role: "entrepreneur", id: Number(p.eb) }; link = "/engine/promote"; }
        else if (Number(p.v) > 0) { owner = { role: "vendor", id: Number(p.v) }; link = "/seller/reviews"; }
        else if (Number(p.b) > 0) { owner = { role: "retailer", id: Number(p.b) }; link = "/seller/reviews"; }
      }
    }
    if (!owner) return;
    await notifyTemplate("review.received", owner, { rating, preview: clip(title ? `${title} — ${body}` : body, 140), link }, { kind: "review" });
  });
export const notifyReviewReply = (reviewId: number, fromName: string, reply: string) =>
  safe(async () => {
    const r = await one<{ reviewer_role: string; reviewer_id: number }>("SELECT reviewer_role, reviewer_id FROM sky_reviews WHERE id = ?", [reviewId]);
    if (!r) return;
    await notifyTemplate("review.reply", { role: r.reviewer_role, id: r.reviewer_id }, { from: clip(fromName, 40) || "The business", preview: clip(reply), link: homeOf(r.reviewer_role) }, { kind: "review" });
  });

export const notifyLoanUpdate = (role: string, id: number, status: string, detail: string, link: string) =>
  safe(async () => {
    await notifyTemplate("loan.status", { role, id }, { status: status.toLowerCase(), detail: clip(detail, 220), link }, { kind: "funding" });
  });

export const notifyCertificate = (role: string, id: number, course: string, code: string) =>
  safe(async () => {
    await notifyTemplate("course.certificate", { role, id }, { course: clip(course, 80), link: `/learn/verify/${code}` }, { kind: "certificate", dedupe: `cert:${code}`, once: true });
  });

export const notifyInfluencerDecision = (influencerId: number, approved: boolean, note: string) =>
  safe(async () => {
    const r = await one<{ owner_role: string; owner_id: number }>("SELECT owner_role, owner_id FROM sky_influencers WHERE id = ?", [influencerId]).catch(() => null);
    if (!r) return;
    await notifyTemplate("influencer.decision", { role: r.owner_role, id: r.owner_id }, { status: approved ? "approved" : "not approved", detail: approved ? "You're in the creator directory — brands can now find and book you." : clip(note, 200) }, { kind: "creator", topic: "influencers" as NotifyTopic });
  });

export { statusLabel };

/** The member opened / read their support chat → its bell row is read too. */
export const clearSupportNotification = (threadId: number) =>
  safe(async () => {
    const t = await one<{ member_role: string | null; member_id: number | null }>("SELECT member_role, member_id FROM sky_chat_threads WHERE id = ?", [threadId]);
    if (t?.member_role && t.member_id) await markThreadNotificationRead({ role: t.member_role, id: t.member_id }, `chat:s${threadId}`);
  });
