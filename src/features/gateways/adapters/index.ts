import "server-only";
import type { GatewayId } from "../types";
import { cashfree } from "./cashfree";
import { paytm } from "./paytm";
import { razorpay } from "./razorpay";
import type { Creds, GatewayAdapter, GatewayOrder, OrderInput, PaymentCheck } from "./types";

export const ADAPTERS: Record<GatewayId, GatewayAdapter> = { razorpay, cashfree, paytm };
export type { Creds, GatewayOrder, OrderInput, PaymentCheck } from "./types";

/** Creates an order on the merchant's own gateway account. */
export const createGatewayOrder = (c: Creds, i: OrderInput): Promise<GatewayOrder> => ADAPTERS[c.gateway].createOrder(c, i);
/** Verifies (HMAC / status call) that a payment really happened. `payload` = fields the gateway returned to the browser. */
export const verifyGatewayPayment = (c: Creds, orderId: string, payload: Record<string, string>): Promise<PaymentCheck> => ADAPTERS[c.gateway].verifyPayment(c, orderId, payload);
