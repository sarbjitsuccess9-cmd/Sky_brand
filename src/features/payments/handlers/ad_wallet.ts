import "server-only";
import { one } from "@/lib/db";
import { fulfilTopup } from "@/features/ads/wallet";
import type { PaidPayment, Quote } from "../types";

// purpose "ad_wallet": refId = sky_ad_topups.id (unpaid). The price is the amount stored when the advertiser chose the top-up
// (validated against Admin → Advertising → Settings) plus the configured GST — the browser never sends a price.
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const t = await one<{ amount: number; gst_percent: number }>(
    `SELECT t.amount, t.gst_percent FROM sky_ad_topups t JOIN sky_ad_advertisers a ON a.id = t.advertiser_id
     WHERE t.id = ? AND a.owner_role = ? AND a.owner_id = ? AND t.status = 'pending_payment'`,
    [Number(refId), payer.role, payer.id],
  );
  if (!t || Number(t.amount) <= 0) return null;
  return { amount: Number(t.amount), gstPercent: Number(t.gst_percent), description: `Sky Ads wallet top-up ₹${Number(t.amount).toLocaleString("en-IN")}` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  await fulfilTopup(Number(refId), payment.payer_role, payment.payer_id, payment.id);
}
