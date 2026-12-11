import "server-only";
import { exec, one } from "@/lib/db";
import { emitEvent, inr, portalBase, receiptNumber, resumeAfterTopup, tellAdvertiser, walletMove } from "./core";

/** A paid top-up becomes wallet money exactly once (safe to call twice). Called by the ad_wallet payment handler. */
export async function fulfilTopup(topupId: number, payerRole: string, payerId: number, paymentId: number): Promise<boolean> {
  const t = await one<{ id: number; advertiser_id: number; amount: number; status: string }>(
    `SELECT t.id, t.advertiser_id, t.amount, t.status FROM sky_ad_topups t JOIN sky_ad_advertisers a ON a.id = t.advertiser_id WHERE t.id = ? AND a.owner_role = ? AND a.owner_id = ?`,
    [topupId, payerRole, payerId],
  );
  if (!t) return false;
  const claimed = await exec("UPDATE sky_ad_topups SET status = 'paid', payment_id = ?, paid_at = NOW(), receipt_no = ? WHERE id = ? AND status <> 'paid'", [paymentId, receiptNumber(t.id, new Date()), t.id]);
  if (!claimed.affectedRows) return false;
  const receipt = receiptNumber(t.id, new Date());
  await walletMove(t.advertiser_id, "topup", Number(t.amount), { type: "topup", key: String(t.id) }, `Wallet top-up — ${receipt}`);
  await resumeAfterTopup(t.advertiser_id);
  await tellAdvertiser({ owner_role: payerRole, owner_id: payerId }, "ad.topup", { amount: inr(Number(t.amount)), receipt, link: `${portalBase(payerRole)}?tab=wallet` }, { link: `${portalBase(payerRole)}?tab=wallet` });
  await emitEvent("ad.wallet.topped_up", { advertiserId: t.advertiser_id, amount: Number(t.amount), paymentId, ownerRole: payerRole, ownerId: payerId });
  return true;
}
