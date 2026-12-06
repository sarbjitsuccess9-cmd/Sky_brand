import "server-only";
import { one } from "@/lib/db";
import { activatePromotion } from "@/features/visibility/promo";
import type { PaidPayment, Quote } from "../types";

// purpose "promotion": refId = sky_promotions.id (unpaid). The price is the one stored when the campaign was created
// from the admin price list; fulfilment creates the sky_highlights row (source 'ad_campaign').
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const p = await one<{ amount: number; gst_percent: number; days: number; slot: string }>(
    "SELECT amount, gst_percent, days, slot FROM sky_promotions WHERE id = ? AND owner_role = ? AND owner_id = ? AND status = 'pending_payment'",
    [Number(refId), payer.role, payer.id],
  );
  if (!p || Number(p.amount) <= 0) return null;
  return { amount: Number(p.amount), gstPercent: Number(p.gst_percent), description: `Highlight — ${p.slot.replace(/_/g, " ")} for ${p.days} days` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  const p = await one<{ id: number }>("SELECT id FROM sky_promotions WHERE id = ? AND owner_role = ? AND owner_id = ?", [Number(refId), payment.payer_role, payment.payer_id]);
  if (p) await activatePromotion(p.id, payment.id);
}
