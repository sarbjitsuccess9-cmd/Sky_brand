import "server-only";
import { exec, one } from "@/lib/db";
import { runOrderCommission } from "@/features/mlm/engine";

// MLM payments. refId: "<order_list.id>" = shop / joining order · "s<id>" = service request · "f<id>" = franchise / inventory order.
// Prices come from the DB rows themselves, never the browser.
export async function quote(refId: string, payer: { role: string; id: number }) {
  if (payer.role !== "network") return null;
  if (refId.startsWith("s")) {
    const r = await one<{ name: string; amount: string; payment_status: string }>(
      "SELECT s.name, r.amount, r.payment_status FROM mlm_service_requests r JOIN mlm_services s ON s.id = r.service_id WHERE r.id = ? AND r.member_id = ?", [Number(refId.slice(1)), payer.id]);
    if (!r || r.payment_status !== "pending" || Number(r.amount) <= 0) return null;
    return { amount: Number(r.amount), gstPercent: 0, description: `Sky service: ${r.name}` };
  }
  if (refId.startsWith("f")) {
    const r = await one<{ title: string; amount: string; payment_status: string }>("SELECT title, amount, payment_status FROM mlm_franchise_orders WHERE id = ? AND member_id = ?", [Number(refId.slice(1)), payer.id]);
    if (!r || r.payment_status === "paid") return null;
    return { amount: Number(r.amount), gstPercent: 0, description: `Sky franchise: ${r.title}` };
  }
  const o = await one<{ code: string; total_amount: number; payment_status: string | null }>(
    "SELECT o.code, o.total_amount, o.payment_status FROM order_list o JOIN mlm_orders mo ON mo.order_id = o.id WHERE o.id = ? AND mo.member_id = ?", [Number(refId), payer.id]);
  if (!o || o.payment_status === "paid") return null;
  return { amount: Number(o.total_amount), gstPercent: 0, description: `Sky network order ${o.code}` };
}

export default async function fulfil(refId: string, payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {
  if (refId.startsWith("s")) {
    await exec("UPDATE mlm_service_requests SET payment_status = 'paid', status = IF(status = 'requested', 'in_progress', status) WHERE id = ? AND member_id = ?", [Number(refId.slice(1)), payment.payer_id]);
    return;
  }
  if (refId.startsWith("f")) {
    await exec("UPDATE mlm_franchise_orders SET payment_status = 'paid', status = IF(status = 'requested', 'approved', status) WHERE id = ? AND member_id = ?", [Number(refId.slice(1)), payment.payer_id]);
    return;
  }
  const orderId = Number(refId);
  const o = await one<{ id: number }>("SELECT o.id FROM order_list o JOIN mlm_orders mo ON mo.order_id = o.id WHERE o.id = ? AND mo.member_id = ?", [orderId, payment.payer_id]);
  if (!o) return;
  await exec("UPDATE order_list SET payment_status = 'paid', payment_method = 'online', status = GREATEST(status, 1) WHERE id = ?", [orderId]);
  await exec("INSERT INTO order_status_log (order_id, status, notes) VALUES (?, '1', ?)", [orderId, `Paid online (payment #${payment.id}) · order confirmed`]);
  await runOrderCommission(orderId);
}
