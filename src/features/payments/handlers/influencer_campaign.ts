import "server-only";
import { exec, one } from "@/lib/db";
import { logEvent, promoteEarning } from "@/features/influencers/core";
import { getInfluencerSettings } from "@/features/influencers/queries";

// "influencer_campaign" payment: refId = sky_influencer_engagements.id. The brand pays the agreed fee into Sky's hold (escrow-style);
// staff release the creator's payout after the brand approves the deliverable. Price is always the agreed amount, server side.
type Eng = { id: number; agreed_amount: number | null; funded: number; status: string; title: string };

async function load(refId: string, role: string, id: number) {
  return one<Eng>(
    `SELECT e.id, e.agreed_amount, e.funded, e.status, c.title FROM sky_influencer_engagements e JOIN sky_influencer_campaigns c ON c.id = e.campaign_id
     WHERE e.id = ? AND e.brand_role = ? AND e.brand_id = ?`,
    [Number(refId), role, id],
  );
}

export async function quote(refId: string, payer: { role: string; id: number }) {
  const e = await load(refId, payer.role, payer.id);
  if (!e || e.funded || !e.agreed_amount || Number(e.agreed_amount) <= 0 || !["accepted", "in_review", "revision", "approved"].includes(e.status)) return null;
  const s = await getInfluencerSettings();
  return { amount: Number(e.agreed_amount), gstPercent: s.brand_gst_percent, description: `Creator campaign — ${e.title}` };
}

export default async function fulfil(refId: string, payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {
  const e = await load(refId, payment.payer_role, payment.payer_id);
  if (!e || e.funded) return;
  await exec("UPDATE sky_influencer_engagements SET funded = 1, payment_id = ?, funded_at = NOW() WHERE id = ?", [payment.id, e.id]);
  await logEvent(e.id, "system", "funded", "Payment received — held by Sky until you approve the video");
  await promoteEarning(e.id);
}
