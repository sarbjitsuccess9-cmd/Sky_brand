import "server-only";
import type { PaidPayment, Quote } from "../types";

// purpose "test_payment": ₹1 checkout self-test for staff (Admin → Support → Payments). Nothing is granted when it succeeds.
export async function quote(_refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  if (payer.role !== "admin") return null;
  return { amount: 1, gstPercent: 0, description: "Checkout self-test (₹1)" };
}

export default async function fulfil(_refId: string, _payment: PaidPayment): Promise<void> {}
