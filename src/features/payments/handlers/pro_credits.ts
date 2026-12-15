import "server-only";
import { exec, one } from "@/lib/db";
import { fulfilCreditOrder } from "@/features/pros/lifecycle";
import type { PaidPayment, Quote } from "../types";

// purpose "pro_credits": refId = sky_pro_credit_packs.pack_key. Price from the pack (server side).
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  if (payer.role !== "pro") return null;
  const pack = await one<{ label: string; credits: number; price: number; gst_percent: number }>("SELECT label, credits, price, gst_percent FROM sky_pro_credit_packs WHERE pack_key = ? AND is_active = 1", [refId]);
  const pro = await one<{ status: string }>("SELECT status FROM sky_pros WHERE id = ? AND deleted_at IS NULL", [payer.id]);
  if (!pack || !pro || ["rejected", "suspended"].includes(pro.status)) return null;
  return { amount: Number(pack.price), gstPercent: Number(pack.gst_percent), description: `${pack.label} (${pack.credits} enquiry credits)` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  const pack = await one<{ credits: number; price: number; gst_percent: number }>("SELECT credits, price, gst_percent FROM sky_pro_credit_packs WHERE pack_key = ?", [refId]);
  if (!pack || payment.payer_role !== "pro") return;
  if (await one("SELECT id FROM sky_pro_credit_orders WHERE payment_id = ?", [payment.id])) return;
  const r = await exec("INSERT INTO sky_pro_credit_orders (pro_id, pack_key, credits, amount, gst_percent, status, payment_id) VALUES (?, ?, ?, ?, ?, 'pending_payment', NULL)", [payment.payer_id, refId, pack.credits, payment.amount, pack.gst_percent]);
  await fulfilCreditOrder(r.insertId, payment.id);
}
