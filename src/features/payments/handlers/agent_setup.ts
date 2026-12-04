import "server-only";
import { exec, one } from "@/lib/db";

// "agent_setup" payment: refId = sky_service_requests.id (kind ad_profile, ₹150 + GST per platform, set by the app).
type Req = { id: number; subject: string | null; price: number | null; gst_percent: number; payment_status: string; status: string };

export async function quote(refId: string, payer: { role: string; id: number }) {
  const r = await one<Req>(
    "SELECT id, subject, price, gst_percent, payment_status, status FROM sky_service_requests WHERE id = ? AND requester_role = ? AND requester_id = ? AND kind = 'ad_profile'",
    [Number(refId), payer.role, payer.id],
  );
  if (!r || !r.price || r.status === "cancelled" || ["paid"].includes(r.payment_status)) return null;
  return { amount: Number(r.price), gstPercent: Number(r.gst_percent), description: `Ad profile setup by our agents — ${r.subject ?? "platform"}` };
}

export default async function fulfil(refId: string, payment: { id: number; amount: number; payer_role: string; payer_id: number }): Promise<void> {
  const r = await one<Req>(
    "SELECT id, subject, price, gst_percent, payment_status, status FROM sky_service_requests WHERE id = ? AND requester_role = ? AND requester_id = ?",
    [Number(refId), payment.payer_role, payment.payer_id],
  );
  if (!r || r.payment_status === "paid") return;
  await exec("UPDATE sky_service_requests SET payment_status = 'paid', payment_id = ? WHERE id = ?", [payment.id, r.id]);
  await exec("UPDATE ad_platform_accounts SET status = 'setup_paid' WHERE request_id = ? AND status = 'setup_requested'", [r.id]);
}
