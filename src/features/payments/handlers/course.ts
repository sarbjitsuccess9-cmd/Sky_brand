import "server-only";
import { exec, one } from "@/lib/db";
import type { PaidPayment, Quote } from "../types";

// purpose "course": refId = course_enrollments.id waiting for payment. (Sky Academy also has its own Razorpay flow.)
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const e = await one<{ price: number; title: string }>(
    `SELECT e.price, t.title FROM course_enrollments e JOIN tutorials t ON t.id = e.tutorial_id
     WHERE e.id = ? AND e.user_role = ? AND e.user_id = ? AND e.status = 'pending_payment'`,
    [Number(refId), payer.role, payer.id],
  );
  if (!e || Number(e.price) <= 0) return null;
  return { amount: Number(e.price), gstPercent: 0, description: `Sky Academy — ${e.title}` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  await exec("UPDATE course_enrollments SET status = 'enrolled', paid_at = NOW() WHERE id = ? AND user_role = ? AND user_id = ? AND status = 'pending_payment'", [
    Number(refId),
    payment.payer_role,
    payment.payer_id,
  ]);
}
