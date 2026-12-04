import "server-only";
import { exec, one } from "@/lib/db";
import type { PaidPayment, Quote } from "../types";

// purpose "warehouse": refId = sky_warehouse_bookings.id. The member pays the first month's rent (GST 18%) to confirm the space.
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const b = await one<{ est_amount: string | null; duration_months: number; name: string }>(
    `SELECT b.est_amount, b.duration_months, s.name FROM sky_warehouse_bookings b JOIN sky_stores s ON s.id = b.store_id
     WHERE b.id = ? AND b.member_role = ? AND b.member_id = ? AND b.payment_status IN ('unpaid','pending') AND b.status IN ('requested','quoted','confirmed')`,
    [Number(refId), payer.role, payer.id],
  );
  if (!b || !b.est_amount || Number(b.est_amount) <= 0) return null;
  const month = Math.round((Number(b.est_amount) / Math.max(1, b.duration_months)) * 100) / 100;
  return { amount: month, gstPercent: 18, description: `Warehousing — first month at ${b.name}` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  await exec(
    `UPDATE sky_warehouse_bookings SET payment_status = 'paid', payment_id = ?, status = IF(status IN ('requested','quoted'), 'confirmed', status)
     WHERE id = ? AND member_role = ? AND member_id = ?`,
    [payment.id, Number(refId), payment.payer_role, payment.payer_id],
  );
}
