import "server-only";
import { exec, one } from "@/lib/db";
import type { PaidPayment, Quote } from "../types";

// purpose "webinar": refId = webinar_registrations.id (a held seat waiting for payment). Price = price per seat x seats, set here.
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const r = await one<{ price: number; guests: number; title: string }>(
    `SELECT w.price, r.guests, w.title FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id
     WHERE r.id = ? AND r.user_role = ? AND r.user_id = ? AND r.status = 'registered' AND r.pay_status = 'pending' AND w.status = 'published'`,
    [Number(refId), payer.role, payer.id],
  );
  if (!r || Number(r.price) <= 0) return null;
  const seats = 1 + Number(r.guests);
  return { amount: Number(r.price) * seats, gstPercent: 0, description: `${r.title} (${seats} seat${seats > 1 ? "s" : ""})` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  await exec("UPDATE webinar_registrations SET pay_status = 'paid', paid_at = NOW(), payment_id = ? WHERE id = ? AND user_role = ? AND user_id = ? AND pay_status = 'pending'", [
    payment.id,
    Number(refId),
    payment.payer_role,
    payment.payer_id,
  ]);
}
