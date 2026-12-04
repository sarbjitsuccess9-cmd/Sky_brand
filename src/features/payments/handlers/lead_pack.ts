import "server-only";
import { exec, one } from "@/lib/db";

// "lead_pack" payment: refId = leadgen_pack_orders.id. Price comes from the pack (server side), credits are added when paid.
type Order = { id: number; impressions: number; amount: number; gst_percent: number; status: string; name: string };

export async function quote(refId: string, payer: { role: string; id: number }) {
  const o = await one<Order>(
    `SELECT o.id, o.impressions, o.amount, o.gst_percent, o.status, p.name
     FROM leadgen_pack_orders o JOIN leadgen_packs p ON p.id = o.pack_id WHERE o.id = ? AND o.user_role = ? AND o.user_id = ?`,
    [Number(refId), payer.role, payer.id],
  );
  if (!o || !["pending", "pay_on_call"].includes(o.status)) return null;
  return { amount: Number(o.amount), gstPercent: Number(o.gst_percent), description: `Lead pack ${o.name} — ${o.impressions.toLocaleString("en-IN")} impressions` };
}

export default async function fulfil(refId: string, payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {
  const o = await one<Order>(
    "SELECT o.id, o.impressions, o.amount, o.gst_percent, o.status, '' AS name FROM leadgen_pack_orders o WHERE o.id = ? AND o.user_role = ? AND o.user_id = ?",
    [Number(refId), payment.payer_role, payment.payer_id],
  );
  if (!o || o.status === "paid") return;
  await exec("UPDATE leadgen_pack_orders SET status = 'paid', payment_id = ?, paid_at = NOW() WHERE id = ?", [payment.id, o.id]);
  await exec(
    `INSERT INTO leadgen_accounts (user_role, user_id, credits) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE credits = credits + VALUES(credits)`,
    [payment.payer_role, payment.payer_id, o.impressions],
  );
}
