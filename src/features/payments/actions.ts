"use server";

import { z } from "zod";
import { getSession, requireRole } from "@/lib/session";
import { razorpayEnabled, verifyRazorpaySignature } from "@/features/orders/razorpay";
import { env } from "@/lib/env";
import { fulfilPayment, getPayment, markPaid, startPayment, PURPOSES } from "./server";
import type { PayInput, PayStart } from "./types";

// Client-callable payment actions. Any signed-in member can pay; the price is re-checked on the server (handler quote()).

const Input = z.object({
  purpose: z.enum(PURPOSES as [string, ...string[]]),
  refId: z.union([z.string(), z.number()]).transform((v) => String(v).trim()).pipe(z.string().min(1).max(64)),
  amount: z.coerce.number().min(0).max(10_000_000),
  gstPercent: z.coerce.number().min(0).max(28).optional(),
  description: z.string().trim().max(255).default(""),
});

export async function createPaymentAction(input: PayInput): Promise<PayStart> {
  const s = await getSession();
  if (!s) return { ok: false, error: "Please sign in to pay." };
  const v = Input.safeParse(input);
  if (!v.success) return { ok: false, error: "Something about this payment looks wrong. Please refresh and try again." };
  return startPayment(v.data as PayInput, { role: s.role, id: s.uid, name: s.name, email: s.email });
}

const Verify = z.object({
  paymentId: z.coerce.number().int().positive(),
  orderId: z.string().min(1).max(100),
  razorpayPaymentId: z.string().min(1).max(100),
  signature: z.string().min(1).max(200),
});

/** Called by the Razorpay checkout handler. Checks the HMAC signature, marks paid, runs the purpose handler. */
export async function verifyPaymentAction(input: { paymentId: number; orderId: string; razorpayPaymentId: string; signature: string }): Promise<{ ok: boolean; error?: string }> {
  const s = await getSession();
  if (!s) return { ok: false, error: "Please sign in again." };
  const v = Verify.safeParse(input);
  if (!v.success) return { ok: false, error: "Payment details missing." };
  const p = await getPayment(v.data.paymentId);
  if (!p || p.payer_role !== s.role || p.payer_id !== s.uid) return { ok: false, error: "Payment not found." };
  if (p.razorpay_order_id !== v.data.orderId) return { ok: false, error: "This payment doesn't match the order." };
  if (!verifyRazorpaySignature(v.data.orderId, v.data.razorpayPaymentId, v.data.signature)) return { ok: false, error: "We couldn't verify this payment. If money left your account, our team will sort it out — call us." };
  await markPaid(p.id, v.data.razorpayPaymentId);
  return { ok: true };
}

/* ── Staff ─────────────────────────────────────────────────────────────────────────── */
export type AdminPayResult = { ok: boolean; message: string; ts: number } | undefined;

/** Offline payments: staff confirm money received (UPI/bank) → paid → handler runs. Also "run again" for a failed fulfil. */
export async function adminMarkPaidAction(_p: AdminPayResult, fd: FormData): Promise<AdminPayResult> {
  await requireRole("admin");
  const id = Number(fd.get("id"));
  const note = String(fd.get("note") ?? "").trim().slice(0, 400) || "Marked paid by staff";
  const p = await getPayment(id);
  if (!p) return { ok: false, message: "Payment not found.", ts: Date.now() };
  if (p.status === "paid") {
    await fulfilPayment(id);
    return { ok: true, message: "Already paid — fulfilment re-checked.", ts: Date.now() };
  }
  await markPaid(id, null, note);
  return { ok: true, message: `Payment #${id} marked paid and activated.`, ts: Date.now() };
}

/** For the "Test mode" badge: is online payment on, and is it a test key? (Never returns the key.) */
export async function paymentModeAction(): Promise<{ online: boolean; test: boolean }> {
  return { online: razorpayEnabled(), test: razorpayEnabled() && env.razorpay.keyId.startsWith("rzp_test_") };
}
