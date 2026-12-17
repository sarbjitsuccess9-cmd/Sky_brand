"use server";

import { allowShared, clientIp } from "@/lib/rateLimit";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/env";
import { exec, one, query, transaction } from "@/lib/db";
import { getSession } from "@/lib/session";
import { field } from "@/lib/utils";
import { saveUpload, UploadError } from "@/lib/storage";
import { priceCart, sanitizeCart, sanitizeDest, type PricedCart } from "./pricing";
import { createRazorpayOrder, razorpayEnabled, verifyRazorpaySignature } from "./razorpay";
import { merchantRazorpayOwnerForItems, startMerchantRazorpay, verifyMerchantRazorpay } from "@/features/gateways/storeCheckout";
import { getOrderByCode, getOrderItems, getStatusLog, listOrderReturns, returnEligibility, type OrderItemRow, type OrderReturnRow, type OrderRow, type StatusLogRow } from "./queries";
import { notifyOrderPlaced, notifyOrderPaid } from "@/features/notifications/events";
import { forwardSellerNotification } from "@/features/notifications/seller";
import { emitEvent } from "@/features/automation/emit"; // AU
import { recordShopRedemptions } from "@/features/coupons/core"; // PX

/* ── Cart ─────────────────────────────────────────────────────────────────────────────── */

/** Live prices/stock for the cart page and checkout summary. `dest` (checkout address) applies seller courier rules and delivery areas. */
export async function repriceCartAction(items: { id: number; qty: number }[], coupon?: string | null, dest?: { state?: string; city?: string } | null): Promise<PricedCart> {
  return priceCart(sanitizeCart(items), coupon, undefined, false, sanitizeDest(dest?.state, dest?.city));
}

/* ── Place order ──────────────────────────────────────────────────────────────────────── */

export type PlaceOrderState =
  | {
      error?: string;
      fieldErrors?: Record<string, string>;
      fields?: Record<string, string>;
      razorpay?: { key: string; orderId: string; amount: number; code: string; name: string; email: string; phone: string };
    }
  | undefined;

const addressSchema = z.object({
  name: z.string().min(2, "Enter the full name for delivery.").max(100),
  email: z.email("Enter a valid email so we can send your receipt."),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number."),
  line1: z.string().min(4, "Enter your house / flat and street.").max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(2, "Enter your city.").max(60),
  state: z.string().min(2, "Choose your state.").max(60),
  pincode: z.string().regex(/^\d{6}$/, "Enter a 6-digit pincode."),
  slot: z.enum(["standard", "morning", "evening", "express"]),
  payment: z.enum(["cod", "razorpay"]),
});

// "Deliver to someone else": the buyer stays the customer, the parcel goes to the recipient.
const recipientSchema = z.object({
  r_name: z.string().min(2, "Enter the recipient's full name.").max(100),
  r_phone: z.string().regex(/^[6-9]\d{9}$/, "Enter the recipient's 10-digit mobile number."),
});

export async function placeOrderAction(_prev: PlaceOrderState, fd: FormData): Promise<PlaceOrderState> {
  let items: { id: number; qty: number }[];
  try {
    items = sanitizeCart(JSON.parse(field(fd, "items") || "[]"));
  } catch {
    items = [];
  }
  if (!items.length) return { error: "Your cart is empty. Add something you love first." };

  const raw = Object.fromEntries(["name", "email", "phone", "line1", "line2", "city", "state", "pincode", "slot", "payment", "gift", "r_name", "r_phone"].map((k) => [k, field(fd, k)]));
  raw.phone = (raw.phone ?? "").replace(/\D/g, "").slice(-10);
  raw.r_phone = (raw.r_phone ?? "").replace(/\D/g, "").slice(-10);
  const parsed = addressSchema.safeParse(raw);
  const gift = raw.gift === "1";
  const rec = gift ? recipientSchema.safeParse(raw) : null;
  if (!parsed.success || (rec && !rec.success)) {
    const fieldErrors: Record<string, string> = {};
    for (const i of [...(parsed.success ? [] : parsed.error.issues), ...(rec && !rec.success ? rec.error.issues : [])]) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Please check the highlighted details.", fieldErrors, fields: raw };
  }
  const a = parsed.data;
  const recipient = rec?.success ? { name: rec.data.r_name, phone: rec.data.r_phone } : { name: a.name, phone: a.phone };
  // A store that connected its own Razorpay takes the payment directly (src/features/gateways).
  const merchantOwner = a.payment === "razorpay" ? await merchantRazorpayOwnerForItems(items.map((i) => i.id)) : null;
  if (a.payment === "razorpay" && !razorpayEnabled() && !merchantOwner) return { error: "Online payment isn't available right now. Choose Cash on Delivery.", fields: raw };

  const session = await getSession();
  const clientId = session?.role === "customer" ? session.uid : null;
  const coupon = field(fd, "coupon") || null;
  const slotLabel = { standard: "Standard delivery", morning: "Morning slot (8–12)", evening: "Evening slot (5–9)", express: "Express (same / next day)" }[a.slot];
  const address = [a.line1, a.line2, a.city, `${a.state} - ${a.pincode}`].filter(Boolean).join(", ");

  let created: { id: number; code: string; total: number };
  try {
    created = await transaction(async (conn) => {
      const priced = await priceCart(items, coupon, conn, true, { state: a.state, city: a.city });
      const lines = priced.lines.filter((l) => l.available);
      if (!lines.length) throw new UserError(priced.issues[0] ?? "Everything in your cart is out of stock.");
      if (priced.blocked) throw new UserError(priced.issues.join(" "));
      const changed = priced.lines.some((l) => l.qty !== l.requestedQty);
      if (changed) throw new UserError(`${priced.issues.join(" ")} Review your cart and place the order again.`);

      const vendors = new Set(lines.map((l) => l.ebVendorId ?? 0));
      const single = vendors.size === 1 ? [...vendors][0] : 0;
      const expressFee = a.slot === "express" ? 99 : 0;
      const total = priced.total + expressFee;
      const itemsJson = JSON.stringify(lines.map((l) => ({ id: l.id, name: l.name, price: l.price, qty: l.qty })));
      const shipNote = priced.groups.length > 1 ? `Shipping ₹${priced.shipping} (${priced.groups.map((g) => `${g.seller} ₹${g.charge}`).join(", ")})` : priced.shipping ? `Shipping ₹${priced.shipping}` : "Free shipping";
      const notes = [slotLabel, priced.coupon ? `Coupon ${priced.coupon} −₹${priced.couponDiscount}` : null, shipNote, expressFee ? `Express ₹${expressFee}` : null, gift ? `Gift / deliver to ${recipient.name}` : null]
        .filter(Boolean)
        .join(" · ");

      const { insertId } = await conn
        .query(
          `INSERT INTO order_list
             (code, client_id, user_type, order_type, source, source_user_id, vendor_id, total_amount, delivery_address,
              recipient_name, recipient_email, recipient_phone, order_items, payment_method, payment_status,
              customer_name, customer_email, customer_mobile, notes, is_self_order, status, date_created)
           VALUES (?, ?, 'customer', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, 0, NOW())`,
          [
            `TMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            clientId,
            lines.some((l) => l.channel === "b2b") ? "b2b" : "retail",
            single ? "storefront" : "marketplace",
            single ? String(single) : null,
            total,
            address,
            recipient.name,
            a.email.toLowerCase(),
            recipient.phone,
            itemsJson,
            a.payment,
            a.name,
            a.email.toLowerCase(),
            a.phone,
            notes,
            gift ? 0 : 1,
          ],
        )
        .then(([r]) => r as { insertId: number });
      const code = `SKY-${2600 + insertId}`;
      await conn.query("UPDATE order_list SET code = ? WHERE id = ?", [code, insertId]);
      if (priced.couponIds?.length) {
        // PX: DB coupons — usage counters + redemption rows inside the same transaction (a used-up code rolls the order back).
        try {
          await recordShopRedemptions(conn, session ? { role: session.role, id: session.uid } : null, insertId, priced.couponIds, priced.couponDiscount, priced.subtotal);
        } catch (e) {
          if ((e as Error).message === "coupon-exhausted") throw new UserError("That coupon has just been fully used. Remove it and place your order again.");
          throw e;
        }
      }

      for (const l of lines) {
        await conn.query(
          `INSERT INTO order_items (order_id, product_id, product_name, product_price, subtotal, product_data, quantity, price, total, date_created)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [insertId, l.id, l.name, String(l.price), String(l.lineTotal), JSON.stringify({ eb_vendor_id: l.ebVendorId, seller: `${l.sellerRole}:${l.sellerId}` }).slice(0, 155), l.qty, l.price, l.lineTotal],
        );
        await conn.query("UPDATE product_list SET stock = GREATEST(CAST(stock AS SIGNED) - ?, 0) WHERE id = ?", [l.qty, l.id]);
      }
      // One parcel row per seller (courier charge + rule) and a heads-up to Seller Hub sellers.
      for (const g of priced.groups) {
        await conn.query(
          "INSERT INTO sky_order_shipping (order_id, seller_role, seller_id, seller_name, items_total, charge, eta_days, rule) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [insertId, g.sellerRole, g.sellerId, g.seller.slice(0, 200), g.itemsTotal, g.charge, g.etaDays, g.rule.slice(0, 120)],
        );
        if (g.sellerRole === "vendor" || g.sellerRole === "retailer") {
          const n = lines.filter((l) => g.lineIds.includes(l.id)).reduce((x, l) => x + l.qty, 0);
          await conn.query("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, 'order', ?, ?, ?)", [
            g.sellerRole,
            g.sellerId,
            `New order ${code}`,
            `${n} item${n === 1 ? "" : "s"} · ₹${Math.round(g.itemsTotal).toLocaleString("en-IN")} · ship to ${a.city}, ${a.state}`,
            `/seller/orders/${code}`,
          ]);
        }
      }
      await conn.query("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, '0', ?, NULL)", [
        insertId,
        a.payment === "cod" ? "Order placed · Cash on Delivery" : "Order placed · awaiting online payment",
      ]);
      if (clientId) {
        await conn.query("UPDATE client_list SET contact = IF(contact = '', ?, contact), address = IF(address = '', ?, address) WHERE id = ?", [a.phone, address, clientId]);
      }
      return { id: insertId, code, total };
    });
  } catch (err) {
    if (err instanceof UserError) return { error: err.message, fields: raw };
    console.error("placeOrderAction", err);
    return { error: "We couldn't place your order just now. Nothing was charged — please try again.", fields: raw };
  }
  await notifyOrderPlaced(created.id); // inbox + push for the customer and every seller / business in the order
  await emitEvent("order.created", { orderId: created.id, code: created.code, total: created.total, payment: a.payment, ...(clientId ? { userRole: "customer", userId: clientId } : {}) }, clientId ? { role: "customer", id: clientId } : null);

  const jar = await cookies();
  jar.set("sky_last_order", created.code, { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/", maxAge: 60 * 60 * 24 * 7 });

  if (a.payment === "razorpay") {
    try {
      const rp = merchantOwner ? await startMerchantRazorpay(merchantOwner, created.total, created.code) : { ...(await createRazorpayOrder(created.total, created.code)), key: env.razorpay.keyId };
      await exec("UPDATE order_list SET razorpay_order_id = ? WHERE id = ?", [rp.id, created.id]);
      return { razorpay: { key: rp.key, orderId: rp.id, amount: rp.amount, code: created.code, name: a.name, email: a.email, phone: a.phone } };
    } catch (err) {
      console.error("razorpay create", err);
      await exec("UPDATE order_list SET payment_method = 'cod', notes = CONCAT(COALESCE(notes,''), ' · Online payment unavailable, switched to COD') WHERE id = ?", [created.id]);
    }
  }
  redirect(`/checkout/success?code=${encodeURIComponent(created.code)}`);
}

class UserError extends Error {}

/** Called by the browser after Razorpay checkout succeeds. */
export async function verifyRazorpayAction(input: { code: string; orderId: string; paymentId: string; signature: string }): Promise<{ ok: boolean; error?: string }> {
  const order = await one<{ id: number; client_id: number | null; total_amount: number; razorpay_order_id: string | null }>(
    "SELECT id, client_id, total_amount, razorpay_order_id FROM order_list WHERE code = ? LIMIT 1",
    [input.code],
  );
  if (!order || order.razorpay_order_id !== input.orderId) return { ok: false, error: "We couldn't match this payment to your order." };
  const merchantOk = await verifyMerchantRazorpay(order.id, input.orderId, input.paymentId, input.signature);
  if (!(merchantOk ?? verifyRazorpaySignature(input.orderId, input.paymentId, input.signature))) return { ok: false, error: "Payment signature check failed." };
  await exec(
    "UPDATE order_list SET payment_status = 'paid', razorpay_payment_id = ?, razorpay_signature = ?, transaction_id = ?, status = IF(status = 0, 1, status) WHERE id = ?",
    [input.paymentId, input.signature, input.paymentId, order.id],
  );
  await exec(
    `INSERT INTO payments (order_id, user_id, gateway, gateway_order_id, gateway_payment_id, gateway_signature, amount, currency, payment_status)
     VALUES (?, ?, 'razorpay', ?, ?, ?, ?, 'INR', 'paid')`,
    [order.id, order.client_id ?? 0, input.orderId, input.paymentId, input.signature, order.total_amount],
  );
  await exec("INSERT INTO order_status_log (order_id, status, notes) VALUES (?, '1', 'Payment received · order confirmed')", [order.id]);
  await notifyOrderPaid(order.id);
  await emitEvent("order.paid", { orderId: order.id, code: input.code, total: Number(order.total_amount), ...(order.client_id ? { userRole: "customer", userId: order.client_id } : {}) }, order.client_id ? { role: "customer", id: order.client_id } : null);
  return { ok: true };
}

/* ── Customer actions ─────────────────────────────────────────────────────────────────── */

export async function cancelOrderAction(fd: FormData) {
  const session = await getSession();
  const code = field(fd, "code");
  if (!session || session.role !== "customer") redirect(`/login?next=/account/orders/${encodeURIComponent(code)}`);
  const order = await getOrderByCode(code);
  if (!order || order.client_id !== session.uid) redirect("/account");
  if (order.status === 0 || order.status === 1) {
    await transaction(async (conn) => {
      await conn.query("UPDATE order_list SET status = 5, date_updated = NOW() WHERE id = ? AND status IN (0,1)", [order.id]);
      const items = await query<{ product_id: number; quantity: number }>("SELECT product_id, quantity FROM order_items WHERE order_id = ?", [order.id], conn);
      for (const i of items) await conn.query("UPDATE product_list SET stock = CAST(stock AS SIGNED) + ? WHERE id = ?", [i.quantity, i.product_id]);
      await conn.query("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, '5', 'Cancelled by customer', ?)", [order.id, session.uid]);
    });
  }
  redirect(`/account/orders/${encodeURIComponent(order.code)}?cancelled=1`);
}

export type TrackState =
  | {
      error?: string;
      order?: Pick<OrderRow, "code" | "status" | "date_created" | "tracking_id" | "payment_method" | "payment_status" | "total_amount" | "notes">;
      items?: OrderItemRow[];
      log?: StatusLogRow[];
      returns?: OrderReturnRow[];
      city?: string;
    }
  | undefined;

/** Public tracking: order code + the email or phone used at checkout. */
export async function trackOrderAction(_prev: TrackState, fd: FormData): Promise<TrackState> {
  if (!(await allowShared(`track:${await clientIp()}`, 30, 600_000))) return { error: "Too many lookups. Please wait a few minutes and try again." };
  const code = field(fd, "code").toUpperCase();
  const contact = field(fd, "contact").toLowerCase();
  if (!code || !contact) return { error: "Enter your order number and the email or phone you used." };
  const order = await getOrderByCode(code);
  const digits = contact.replace(/\D/g, "").slice(-10);
  const matches =
    order &&
    ((order.customer_email ?? order.recipient_email ?? "").toLowerCase() === contact ||
      (digits.length === 10 && (order.customer_mobile ?? order.recipient_phone ?? "").replace(/\D/g, "").slice(-10) === digits));
  if (!order || !matches) return { error: "We couldn't find an order with those details. Check the order number (e.g. SKY-2701) and contact." };
  const [items, log, returns] = await Promise.all([getOrderItems(order.id), getStatusLog(order.id), listOrderReturns(order.id)]);
  const parts = order.delivery_address.split(",").map((s) => s.trim());
  return {
    order: {
      code: order.code,
      status: order.status,
      date_created: order.date_created,
      tracking_id: order.tracking_id,
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      total_amount: order.total_amount,
      notes: order.notes,
    },
    items,
    log,
    returns,
    city: parts.length >= 2 ? parts[parts.length - 2] : undefined,
  };
}

/* ── Returns (buyer) ──────────────────────────────────────────────────────────────────── */

export type ReturnState = { ok?: boolean; error?: string; message?: string } | undefined;

const RETURN_REASONS = ["damaged", "wrong_item", "not_as_described", "size_fit", "quality", "changed_mind", "other"] as const;
const returnSchema = z.object({
  code: z.string().min(3).max(100),
  reason: z.enum(RETURN_REASONS, { message: "Tell us why you're returning it." }),
  details: z.string().trim().max(1000).optional().default(""),
});

/**
 * A signed-in shopper asks to return delivered items (within each seller's return window).
 * Creates one seller_returns row per item (requested_by = buyer) and notifies Seller Hub sellers.
 */
export async function requestReturnAction(_prev: ReturnState, fd: FormData): Promise<ReturnState> {
  const session = await getSession();
  const code = field(fd, "code");
  if (!session || session.role !== "customer") return { error: "Sign in to the account you ordered with to start a return." };
  const v = returnSchema.safeParse({ code, reason: field(fd, "reason"), details: field(fd, "details") });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the return details." };
  const order = await getOrderByCode(v.data.code);
  if (!order || order.client_id !== session.uid) return { error: "We couldn't find that order in your account." };

  const eligible = await returnEligibility(order);
  const picked = eligible.filter((it) => fd.get(`item_${it.order_item_id}`) === "1");
  if (!picked.length) return { error: "Pick at least one item to return." };
  for (const it of picked) {
    if (!it.can_return) return { error: `${it.product_name}: ${it.reason_blocked ?? "can't be returned."}` };
  }

  const files = fd.getAll("photos").filter((f): f is File => typeof f !== "string" && f.size > 0).slice(0, 4);
  const photos: string[] = [];
  try {
    for (const f of files) {
      const url = await saveUpload(f, `returns/${order.id}`);
      if (url) photos.push(url);
    }
  } catch (e) {
    return { error: e instanceof UploadError ? e.message : "A photo couldn't be uploaded — try a smaller JPG or PNG." };
  }
  if (["damaged", "wrong_item", "not_as_described"].includes(v.data.reason) && !photos.length) return { error: "Add a photo so the seller can approve this quickly." };

  await transaction(async (conn) => {
    for (const it of picked) {
      const qty = Math.min(it.quantity, Math.max(1, Math.floor(Number(fd.get(`qty_${it.order_item_id}`)) || it.quantity)));
      await conn.query(
        `INSERT INTO seller_returns (seller_role, seller_id, order_id, order_item_id, product_id, product_name, customer_name, customer_email, quantity,
           reason, details, refund_amount, status, requested_by, client_id, photos)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', 'buyer', ?, ?)`,
        [
          it.seller_role,
          it.seller_id,
          order.id,
          it.order_item_id,
          it.product_id,
          it.product_name.slice(0, 255),
          (order.customer_name ?? order.recipient_name ?? "").slice(0, 150),
          (order.customer_email ?? order.recipient_email ?? "").slice(0, 150),
          qty,
          v.data.reason,
          v.data.details || null,
          Math.round(it.price * qty * 100) / 100,
          session.uid,
          photos.length ? JSON.stringify(photos) : null,
        ],
      );
      if (it.seller_role === "vendor" || it.seller_role === "retailer") {
        await conn.query("INSERT INTO seller_notifications (seller_role, seller_id, kind, title, body, link) VALUES (?, ?, 'return', ?, ?, '/seller/returns')", [
          it.seller_role,
          it.seller_id,
          `Return requested · ${order.code}`,
          `${qty} × ${it.product_name} — ${v.data.reason.replace(/_/g, " ")}`,
        ]);
        await forwardSellerNotification({ role: it.seller_role, id: it.seller_id }, { kind: "return", title: `Return requested · ${order.code}`, body: `${qty} × ${it.product_name} — ${v.data.reason.replace(/_/g, " ")}`, link: "/seller/returns" });
      }
    }
    await conn.query("INSERT INTO order_status_log (order_id, status, notes, created_by) VALUES (?, ?, ?, ?)", [
      order.id,
      String(order.status),
      `Return requested for ${picked.length} item${picked.length === 1 ? "" : "s"}`,
      session.uid,
    ]);
  });
  return { ok: true, message: "Return requested — the seller usually replies within 48 hours. Keep the item and its packaging ready for pickup." };
}
