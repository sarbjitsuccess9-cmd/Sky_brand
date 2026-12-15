import "server-only";
import { exec, one } from "@/lib/db";
import { activateSubscription } from "@/features/pros/lifecycle";
import type { PaidPayment, Quote } from "../types";

// purpose "pro_plan": refId = sky_pro_plans.plan_key. Only a professional can buy it, only an active paid plan that fits their type,
// and the price + GST come from sky_pro_plans — the browser never sends an amount.
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  if (payer.role !== "pro") return null;
  const plan = await one<{ label: string; price: number; gst_percent: number; duration_days: number; type_keys: string }>("SELECT label, price, gst_percent, duration_days, type_keys FROM sky_pro_plans WHERE plan_key = ? AND is_active = 1", [refId]);
  const pro = await one<{ type_key: string; status: string }>("SELECT type_key, status FROM sky_pros WHERE id = ? AND deleted_at IS NULL", [payer.id]);
  if (!plan || !pro || Number(plan.price) <= 0 || ["rejected", "suspended"].includes(pro.status)) return null;
  if (plan.type_keys && !plan.type_keys.split(",").includes(pro.type_key)) return null;
  return { amount: Number(plan.price), gstPercent: Number(plan.gst_percent), description: `Partner plan ${plan.label} — ${plan.duration_days} days` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  const plan = await one<{ plan_key: string; price: number; gst_percent: number; duration_days: number }>("SELECT plan_key, price, gst_percent, duration_days FROM sky_pro_plans WHERE plan_key = ?", [refId]);
  if (!plan || payment.payer_role !== "pro") return;
  const dup = await one<{ id: number }>("SELECT id FROM sky_pro_subscriptions WHERE payment_id = ?", [payment.id]);
  if (dup) return;
  const r = await exec("INSERT INTO sky_pro_subscriptions (pro_id, plan_key, status, amount, gst_percent, duration_days) VALUES (?, ?, 'pending_payment', ?, ?, ?)", [payment.payer_id, plan.plan_key, payment.amount, plan.gst_percent, plan.duration_days]);
  await activateSubscription(r.insertId, payment.id);
}
