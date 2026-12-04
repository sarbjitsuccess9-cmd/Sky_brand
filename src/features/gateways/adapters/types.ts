import type { GatewayId, GatewayMode } from "../types";

export type Creds = {
  gateway: GatewayId;
  mode: GatewayMode;
  keyId: string;
  secret: string;
  extra: { merchantKey?: string; website?: string; webhookSecret?: string };
};

export type OrderInput = { amount: number; ref: string; customer?: { id?: string; name?: string; email?: string; phone?: string }; returnUrl?: string };
export type GatewayOrder = {
  gatewayOrderId: string;
  /** Public identifier safe for the browser (Razorpay key id, Cashfree payment session, Paytm txn token + MID). */
  publicKey: string;
  amount: number;
  currency: "INR";
  client: Record<string, string>;
};
export type PaymentCheck = { ok: boolean; orderId?: string; paymentId?: string; error?: string };
export type VerifyResult = { status: "verified" | "invalid" | "unverified"; message: string };
export type WebhookEvent = { ok: boolean; orderId?: string; paymentId?: string; paid?: boolean; failed?: boolean };

export interface GatewayAdapter {
  createOrder(c: Creds, i: OrderInput): Promise<GatewayOrder>;
  /** Server-side proof that a payment is genuine (HMAC check or a status call). payload = the fields the gateway returned to the browser. */
  verifyPayment(c: Creds, orderId: string, payload: Record<string, string>): Promise<PaymentCheck>;
  /** Lightweight call proving the keys work. */
  verifyKeys(c: Creds): Promise<VerifyResult>;
  verifyWebhook(c: Creds, rawBody: string, headers: Headers): WebhookEvent;
}

export const timeout = () => AbortSignal.timeout(9000);
export const basic = (a: string, b: string) => `Basic ${Buffer.from(`${a}:${b}`).toString("base64")}`;
