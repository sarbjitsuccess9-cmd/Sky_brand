import "server-only";
import { exec, one } from "@/lib/db";
import type { PaidPayment, Quote } from "../types";

// purpose "automation_service": refId = sky_service_orders.id the buyer pays for before the job (GST 18%).
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const o = await one<{ amount: string; name: string }>(
    `SELECT o.amount, s.name FROM sky_service_orders o JOIN sky_automation_services s ON s.id = o.service_id
     WHERE o.id = ? AND o.buyer_role = ? AND o.buyer_id = ? AND o.payment_status IN ('unpaid','pending') AND o.status <> 'cancelled'`,
    [Number(refId), payer.role, payer.id],
  );
  if (!o || Number(o.amount) <= 0) return null;
  return { amount: Number(o.amount), gstPercent: 18, description: `Automation service — ${o.name}` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  await exec(
    `UPDATE sky_service_orders SET payment_status = 'paid', payment_id = ?, status = IF(status = 'requested', 'accepted', status)
     WHERE id = ? AND buyer_role = ? AND buyer_id = ?`,
    [payment.id, Number(refId), payment.payer_role, payment.payer_id],
  );
}
