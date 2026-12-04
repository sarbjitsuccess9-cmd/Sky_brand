import "server-only";
import { exec, one } from "@/lib/db";
import { formatDate } from "@/lib/format";
import type { PaidPayment, Quote } from "../types";

// purpose "expert_session": refId = consultant_bookings.id. Payable once the expert has confirmed a paid (not free) session.
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const b = await one<{ price_quoted: number; name: string; scheduled_at: string }>(
    `SELECT b.price_quoted, c.name, b.scheduled_at FROM consultant_bookings b JOIN consultants c ON c.id = b.consultant_id
     WHERE b.id = ? AND b.user_role = ? AND b.user_id = ? AND b.status = 'confirmed' AND b.is_free = 0 AND b.paid_at IS NULL`,
    [Number(refId), payer.role, payer.id],
  );
  if (!b || Number(b.price_quoted) <= 0) return null;
  return { amount: Number(b.price_quoted), gstPercent: 0, description: `Session with ${b.name} on ${formatDate(b.scheduled_at)}` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  await exec("UPDATE consultant_bookings SET paid_at = NOW(), payment_id = ? WHERE id = ? AND user_role = ? AND user_id = ? AND paid_at IS NULL", [
    payment.id,
    Number(refId),
    payment.payer_role,
    payment.payer_id,
  ]);
}
