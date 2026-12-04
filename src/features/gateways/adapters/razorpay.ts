import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { basic, timeout, type GatewayAdapter } from "./types";

const API = "https://api.razorpay.com/v1";
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const razorpay: GatewayAdapter = {
  async createOrder(c, i) {
    const res = await fetch(`${API}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: basic(c.keyId, c.secret) },
      body: JSON.stringify({ amount: Math.round(i.amount * 100), currency: "INR", receipt: i.ref.slice(0, 40) }),
      signal: timeout(),
    });
    if (!res.ok) throw new Error(`Razorpay refused the order (${res.status}).`);
    const o = (await res.json()) as { id: string };
    return { gatewayOrderId: o.id, publicKey: c.keyId, amount: i.amount, currency: "INR", client: { key: c.keyId, order_id: o.id, amount: String(Math.round(i.amount * 100)) } };
  },

  async verifyPayment(c, orderId, p) {
    const paymentId = p.razorpay_payment_id ?? "";
    const sig = p.razorpay_signature ?? "";
    if (!paymentId || !sig) return { ok: false, error: "Missing payment details." };
    const expected = createHmac("sha256", c.secret).update(`${orderId}|${paymentId}`).digest("hex");
    return same(expected, sig) ? { ok: true, orderId, paymentId } : { ok: false, error: "Payment signature did not match." };
  },

  async verifyKeys(c) {
    try {
      const res = await fetch(`${API}/payments?count=1`, { headers: { Authorization: basic(c.keyId, c.secret) }, signal: timeout() });
      if (res.ok) return { status: "verified", message: "Razorpay accepted your keys." };
      if (res.status === 401 || res.status === 403) return { status: "invalid", message: "Razorpay rejected these keys. Check the Key ID and secret." };
      return { status: "unverified", message: `Razorpay answered ${res.status}; saved but not verified.` };
    } catch {
      return { status: "unverified", message: "Couldn't reach Razorpay right now; saved but not verified." };
    }
  },

  verifyWebhook(c, raw, headers) {
    const secret = c.extra.webhookSecret;
    const sig = headers.get("x-razorpay-signature") ?? "";
    if (!secret || !sig) return { ok: false };
    if (!same(createHmac("sha256", secret).update(raw).digest("hex"), sig)) return { ok: false };
    try {
      const j = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
      const e = j.payload?.payment?.entity;
      const ev = j.event ?? "";
      return { ok: true, orderId: e?.order_id, paymentId: e?.id, paid: ev === "payment.captured" || ev === "order.paid", failed: ev === "payment.failed" };
    } catch {
      return { ok: false };
    }
  },
};
