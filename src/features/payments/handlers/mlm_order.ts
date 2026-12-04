import "server-only";
import { exec, one } from "@/lib/db";
import { runOrderCommission } from "@/features/mlm/engine";

// MLM shop order paid online (refId = order_list.id). Price comes from the order itself, never the browser.
export async function quote(refId: string, payer: { role: string; id: number }) {
  if (payer.role !== "network") return null;
  const o = await one<{ code: string; total_amount: number; payment_status: string | null }>(
    "SELECT o.code, o.total_amount, o.payment_status FROM order_list o JOIN mlm_orders mo ON mo.order_id = o.id WHERE o.id = ? AND mo.member_id = ?",
    [Number(refId), payer.id],
  );
  if (!o || o.payment_status === "paid") return null;
  return { amount: Number(o.total_amount), gstPercent: 0, description: `Sky network order ${o.code}` };
}

export default async function fulfil(refId: string, payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {
  const orderId = Number(refId);
  const o = await one<{ id: number }>("SELECT o.id FROM order_list o JOIN mlm_orders mo ON mo.order_id = o.id WHERE o.id = ? AND mo.member_id = ?", [orderId, payment.payer_id]);
  if (!o) return;
  await exec("UPDATE order_list SET payment_status = 'paid', payment_method = 'online', status = GREATEST(status, 1) WHERE id = ?", [orderId]);
  await exec("INSERT INTO order_status_log (order_id, status, notes) VALUES (?, '1', ?)", [orderId, `Paid online (payment #${payment.id}) · order confirmed`]);
  await runOrderCommission(orderId);
}
