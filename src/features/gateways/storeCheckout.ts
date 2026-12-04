import "server-only";
import { exec, one } from "@/lib/db";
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
