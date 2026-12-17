import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { timeout, type Creds, type GatewayAdapter } from "./types";

const base = (c: Creds) => (c.mode === "live" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg");
const headers = (c: Creds) => ({ "Content-Type": "application/json", "x-client-id": c.keyId, "x-client-secret": c.secret, "x-api-version": "2023-08-01" });

export const cashfree: GatewayAdapter = {
  async createOrder(c, i) {
    const orderId = `${i.ref}-${randomBytes(3).toString("hex")}`.replace(/[^\w-]/g, "").slice(0, 45);
    const res = await fetch(`${base(c)}/orders`, {
      method: "POST",
      headers: headers(c),
      body: JSON.stringify({
        order_id: orderId,
        order_amount: Number(i.amount.toFixed(2)),
        order_currency: "INR",
        customer_details: { customer_id: (i.customer?.id ?? "guest").replace(/\W/g, "").slice(0, 40) || "guest", customer_phone: (i.customer?.phone ?? "9999999999").replace(/\D/g, "").slice(-10), customer_email: i.customer?.email, customer_name: i.customer?.name },
        order_meta: i.returnUrl ? { return_url: i.returnUrl } : undefined,
      }),
      signal: timeout(),
    });
    if (!res.ok) throw new Error(`Cashfree refused the order (${res.status}).`);
    const o = (await res.json()) as { order_id: string; payment_session_id: string };
    return { gatewayOrderId: o.order_id, publicKey: o.payment_session_id, amount: i.amount, currency: "INR", client: { payment_session_id: o.payment_session_id, mode: c.mode === "live" ? "production" : "sandbox" } };
  },

  // Cashfree has no browser signature: ask Cashfree for the order's status with our secret.
  async verifyPayment(c, orderId) {
    try {
      const res = await fetch(`${base(c)}/orders/${encodeURIComponent(orderId)}`, { headers: headers(c), signal: timeout() });
      if (!res.ok) return { ok: false, error: "Couldn't confirm the payment with Cashfree." };
      const o = (await res.json()) as { order_status?: string };
      return o.order_status === "PAID" ? { ok: true, orderId } : { ok: false, error: "Payment not completed yet." };
    } catch {
      return { ok: false, error: "Couldn't reach Cashfree." };
    }
  },

  // A lookup of an order that can't exist: 404 order_not_found = keys are good, 401 = keys are wrong. Creates nothing.
  async verifyKeys(c) {
    try {
      const res = await fetch(`${base(c)}/orders/sky_key_check_${Date.now()}`, { headers: headers(c), signal: timeout() });
      if (res.status === 401 || res.status === 403) return { status: "invalid", message: "Cashfree rejected these keys. Check the App ID, secret and test/live mode." };
      if (res.status === 404 || res.ok) return { status: "verified", message: "Cashfree accepted your keys." };
      return { status: "unverified", message: `Cashfree answered ${res.status}; saved but not verified.` };
    } catch {
      return { status: "unverified", message: "Couldn't reach Cashfree right now; saved but not verified." };
    }
  },

  verifyWebhook(c, raw, h) {
    const sig = h.get("x-webhook-signature") ?? "";
    const ts = h.get("x-webhook-timestamp") ?? "";
    if (!sig || !ts || !c.secret) return { ok: false };
    const expected = createHmac("sha256", c.secret).update(ts + raw).digest("base64");
    const a = Buffer.from(expected);
    const b = Buffer.from(sig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false };
    try {
      const j = JSON.parse(raw) as { type?: string; data?: { order?: { order_id?: string }; payment?: { cf_payment_id?: string | number; payment_status?: string } } };
      const st = j.data?.payment?.payment_status;
      return { ok: true, orderId: j.data?.order?.order_id, paymentId: j.data?.payment?.cf_payment_id != null ? String(j.data.payment.cf_payment_id) : undefined, paid: st === "SUCCESS", failed: st === "FAILED" || st === "USER_DROPPED" };
    } catch {
      return { ok: false };
    }
  },
};
