"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/env";
import { exec, one, query, transaction } from "@/lib/db";
import { getSession } from "@/lib/session";
import { field } from "@/lib/utils";
import { priceCart, sanitizeCart, type PricedCart } from "./pricing";
import { createRazorpayOrder, razorpayEnabled, verifyRazorpaySignature } from "./razorpay";
import { getOrderByCode, getOrderItems, getStatusLog, type OrderItemRow, type OrderRow, type StatusLogRow } from "./queries";

/* ── Cart ─────────────────────────────────────────────────────────────────────────────── */

/** Live prices/stock for the cart page and checkout summary. */
export async function repriceCartAction(items: { id: number; qty: number }[], coupon?: string | null): Promise<PricedCart> {
  return priceCart(sanitizeCart(items), coupon);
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

export async function placeOrderAction(_prev: PlaceOrderState, fd: FormData): Promise<PlaceOrderState> {
  let items: { id: number; qty: number }[];
  try {
    items = sanitizeCart(JSON.parse(field(fd, "items") || "[]"));
  } catch {
    items = [];
  }
  if (!items.length) return { error: "Your cart is empty. Add something you love first." };

  const raw = Object.fromEntries(["name", "email", "phone", "line1", "line2", "city", "state", "pincode", "slot", "payment"].map((k) => [k, field(fd, k)]));
  raw.phone = (raw.phone ?? "").replace(/\D/g, "").slice(-10);
  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Please check the highlighted details.", fieldErrors, fields: raw };
  }
  const a = parsed.data;
  if (a.payment === "razorpay" && !razorpayEnabled()) return { error: "Online payment isn't available right now. Choose Cash on Delivery.", fields: raw };

  const session = await getSession();
  const clientId = session?.role === "customer" ? session.uid : null;
  const coupon = field(fd, "coupon") || null;
  const slotLabel = { standard: "Standard delivery", morning: "Morning slot (8–12)", evening: "Evening slot (5–9)", express: "Express (same / next day)" }[a.slot];
  const address = [a.line1, a.line2, a.city, `${a.state} - ${a.pincode}`].filter(Boolean).join(", ");

  let created: { id: number; code: string; total: number };
  try {
    created = await transaction(async (conn) => {
      const priced = await priceCart(items, coupon, conn, true);
      const lines = priced.lines.filter((l) => l.available);
      if (!lines.length) throw new UserError(priced.issues[0] ?? "Everything in your cart is out of stock.");
      const changed = priced.lines.some((l) => l.qty !== l.requestedQty);
      if (changed) throw new UserError(`${priced.issues.join(" ")} Review your cart and place the order again.`);

      const vendors = new Set(lines.map((l) => l.ebVendorId ?? 0));
      const single = vendors.size === 1 ? [...vendors][0] : 0;
      const expressFee = a.slot === "express" ? 99 : 0;
      const total = priced.total + expressFee;
      const itemsJson = JSON.stringify(lines.map((l) => ({ id: l.id, name: l.name, price: l.price, qty: l.qty })));
      const notes = [slotLabel, priced.coupon ? `Coupon ${priced.coupon} −₹${priced.couponDiscount}` : null, priced.shipping ? `Shipping ₹${priced.shipping}` : "Free shipping", expressFee ? `Express ₹${expressFee}` : null]
        .filter(Boolean)
        .join(" · ");

      const { insertId } = await conn
        .query(
          `INSERT INTO order_list
             (code, client_id, user_type, order_type, source, source_user_id, vendor_id, total_amount, delivery_address,
              recipient_name, recipient_email, recipient_phone, order_items, payment_method, payment_status,
              customer_name, customer_email, customer_mobile, notes, is_self_order, status, date_created)
           VALUES (?, ?, 'customer', 'retail', ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 1, 0, NOW())`,
          [
            `TMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            clientId,
            single ? "storefront" : "marketplace",
            single ? String(single) : null,
            total,
            address,
            a.name,
            a.email.toLowerCase(),
            a.phone,
            itemsJson,
            a.payment,
            a.name,
            a.email.toLowerCase(),
            a.phone,
            notes,
          ],
        )
        .then(([r]) => r as { insertId: number });
      const code = `SKY-${2600 + insertId}`;
      await conn.query("UPDATE order_list SET code = ? WHERE id = ?", [code, insertId]);

      for (const l of lines) {
        await conn.query(
          `INSERT INTO order_items (order_id, product_id, product_name, product_price, subtotal, product_data, quantity, price, total, date_created)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [insertId, l.id, l.name, String(l.price), String(l.lineTotal), JSON.stringify({ eb_vendor_id: l.ebVendorId }), l.qty, l.price, l.lineTotal],
        );
        await conn.query("UPDATE product_list SET stock = GREATEST(CAST(stock AS SIGNED) - ?, 0) WHERE id = ?", [l.qty, l.id]);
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

  const jar = await cookies();
  jar.set("sky_last_order", created.code, { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/", maxAge: 60 * 60 * 24 * 7 });

  if (a.payment === "razorpay") {
    try {
      const rp = await createRazorpayOrder(created.total, created.code);
      await exec("UPDATE order_list SET razorpay_order_id = ? WHERE id = ?", [rp.id, created.id]);
      return { razorpay: { key: env.razorpay.keyId, orderId: rp.id, amount: rp.amount, code: created.code, name: a.name, email: a.email, phone: a.phone } };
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
  if (!verifyRazorpaySignature(input.orderId, input.paymentId, input.signature)) return { ok: false, error: "Payment signature check failed." };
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
  | { error?: string; order?: Pick<OrderRow, "code" | "status" | "date_created" | "tracking_id" | "payment_method" | "payment_status" | "total_amount" | "notes">; items?: OrderItemRow[]; log?: StatusLogRow[]; city?: string }
  | undefined;

/** Public tracking: order code + the email or phone used at checkout. */
export async function trackOrderAction(_prev: TrackState, fd: FormData): Promise<TrackState> {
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
  const [items, log] = await Promise.all([getOrderItems(order.id), getStatusLog(order.id)]);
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
    city: parts.length >= 2 ? parts[parts.length - 2] : undefined,
  };
}
