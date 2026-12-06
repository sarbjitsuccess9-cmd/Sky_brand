import "server-only";
import { exec, one, query } from "@/lib/db";
import { createGatewayOrder, verifyGatewayPayment, type GatewayOrder } from "./adapters";
import { getDefaultGatewayCreds, getGatewayCreds } from "./queries";
import type { GatewayId } from "./types";

// Adapter between a storefront checkout and the merchant's own payment gateway.
//   const gw = await storeGateway(ownerId);                  // null → fall back to Sky's checkout / COD
//   const r  = await startStorePayment({ ownerId, ref: orderCode, amount, customer });   // → open the gateway with r.order.client
//   const c  = await confirmStorePayment({ ownerId, gateway, orderId, payload });        // → c.ok: mark the shop order paid
// ownerId = eb_vendor_list.id of the store owner (product_list.eb_vendor_id / user_websites.user_id).

export async function storeGateway(ownerId: number): Promise<{ gateway: GatewayId; mode: "test" | "live" } | null> {
  const c = await getDefaultGatewayCreds(ownerId);
  return c ? { gateway: c.gateway, mode: c.mode } : null;
}

export async function startStorePayment(i: {
  ownerId: number;
  ref: string;
  amount: number;
  customer?: { id?: string; name?: string; email?: string; phone?: string };
  returnUrl?: string;
}): Promise<{ ok: true; gateway: GatewayId; order: GatewayOrder } | { ok: false; error: string }> {
  const creds = await getDefaultGatewayCreds(i.ownerId);
  if (!creds) return { ok: false, error: "This store hasn't connected a payment gateway." };
  if (!Number.isFinite(i.amount) || i.amount <= 0) return { ok: false, error: "Nothing to pay." };
  try {
    const order = await createGatewayOrder(creds, { amount: i.amount, ref: i.ref, customer: i.customer, returnUrl: i.returnUrl });
    await exec("INSERT INTO sky_gateway_orders (eb_vendor_id, gateway, ref, gateway_order_id, amount) VALUES (?, ?, ?, ?, ?)", [i.ownerId, creds.gateway, i.ref.slice(0, 64), order.gatewayOrderId, i.amount.toFixed(2)]);
    return { ok: true, gateway: creds.gateway, order };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The payment couldn't be started." };
  }
}

/** Verifies the payment with the gateway (signature or status call) and records it. Returns the shop's order ref when genuine. */
export async function confirmStorePayment(i: { ownerId: number; gateway: GatewayId; orderId: string; payload: Record<string, string> }): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  const row = await one<{ ref: string; status: string }>("SELECT ref, status FROM sky_gateway_orders WHERE eb_vendor_id = ? AND gateway = ? AND gateway_order_id = ?", [i.ownerId, i.gateway, i.orderId]);
  if (!row) return { ok: false, error: "We don't know this payment." };
  if (row.status === "paid") return { ok: true, ref: row.ref };
  const creds = await getGatewayCreds(i.ownerId, i.gateway);
  if (!creds) return { ok: false, error: "Gateway not connected." };
  const r = await verifyGatewayPayment(creds, i.orderId, i.payload);
  if (!r.ok) return { ok: false, error: r.error ?? "Payment could not be verified." };
  await exec("UPDATE sky_gateway_orders SET status = 'paid', gateway_payment_id = ?, paid_at = NOW() WHERE eb_vendor_id = ? AND gateway = ? AND gateway_order_id = ?", [r.paymentId ?? null, i.ownerId, i.gateway, i.orderId]);
  return { ok: true, ref: row.ref };
}

/** True when the gateway has confirmed (by signature or webhook) a payment for this shop order. */
export async function isStoreOrderPaid(ownerId: number, ref: string): Promise<boolean> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_gateway_orders WHERE eb_vendor_id = ? AND ref = ? AND status = 'paid'", [ownerId, ref]);
  return Number(r?.n ?? 0) > 0;
}

/* ── Hooks used by the shared checkout (src/features/orders/actions.ts) ──
   The site checkout's browser flow is Razorpay's checkout.js, so a store's own Razorpay account is used through it.
   (Cashfree / Paytm need their own hosted flows: use startStorePayment() from a store-specific checkout.) */

/** Owner (eb_vendor_list.id) whose own Razorpay account should take this cart's payment, or null → use Sky's. */
export async function merchantRazorpayOwnerForItems(productIds: number[]): Promise<number | null> {
  const ids = [...new Set(productIds.filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return null;
  const rows = await query<{ eb_vendor_id: number | null }>(`SELECT DISTINCT eb_vendor_id FROM product_list WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
  if (rows.length !== 1 || !rows[0]!.eb_vendor_id) return null;
  const c = await getDefaultGatewayCreds(rows[0]!.eb_vendor_id);
  return c?.gateway === "razorpay" ? rows[0]!.eb_vendor_id : null;
}

/** True when at least one business has a usable Razorpay account (so the checkout may offer online payment). */
export async function anyMerchantRazorpay(): Promise<boolean> {
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_merchant_gateways g JOIN eb_vendor_list e ON e.id = g.eb_vendor_id
     WHERE g.gateway = 'razorpay' AND g.status <> 'invalid' AND COALESCE(e.sky_plan, e.subscription_plan) IN ('summit', 'titan', 'empire', 'enterprise')`,
  );
  return Number(r?.n ?? 0) > 0;
}

/** Creates the Razorpay order on the merchant's account. Throws when it can't (caller falls back to COD). */
export async function startMerchantRazorpay(ownerId: number, amount: number, code: string): Promise<{ id: string; amount: number; key: string }> {
  const r = await startStorePayment({ ownerId, ref: code, amount });
  if (!r.ok || r.gateway !== "razorpay") throw new Error(r.ok ? "Unexpected gateway" : r.error);
  return { id: r.order.gatewayOrderId, amount: Math.round(amount * 100), key: r.order.publicKey };
}

/** Signature check for orders paid on a merchant's account. null = not a merchant order (use Sky's own check). */
export async function verifyMerchantRazorpay(shopOrderId: number, rzpOrderId: string, paymentId: string, signature: string): Promise<boolean | null> {
  const row = await one<{ code: string; source_user_id: string | null }>("SELECT code, source_user_id FROM order_list WHERE id = ? AND source = 'storefront'", [shopOrderId]);
  const ownerId = Number(row?.source_user_id);
  if (!row || !Number.isInteger(ownerId) || ownerId <= 0) return null;
  const known = await one("SELECT id FROM sky_gateway_orders WHERE eb_vendor_id = ? AND gateway = 'razorpay' AND gateway_order_id = ?", [ownerId, rzpOrderId]);
  if (!known) return null;
  const r = await confirmStorePayment({ ownerId, gateway: "razorpay", orderId: rzpOrderId, payload: { razorpay_payment_id: paymentId, razorpay_signature: signature } });
  return r.ok;
}
