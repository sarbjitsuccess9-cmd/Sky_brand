import "server-only";
import { activatePaid, getSalePlan, PLAN_GST } from "@/features/engine/billing/plan";
import { effectsOfPayment } from "@/features/coupons/core";
import { afterPlanPayment } from "@/features/coupons/expiry";
import type { PaidPayment, Quote } from "../types";

// purpose "plan": refId = subscription_plans.plan_id. Only Business Engine accounts (entrepreneurs) pay for plans.
export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  if (payer.role !== "entrepreneur") return null;
  const plan = await getSalePlan(refId);
  if (!plan || plan.contact_only || plan.plan_price <= 0) return null;
  const months = plan.plan_duration_months;
  return { amount: plan.plan_price, gstPercent: PLAN_GST, description: `${plan.plan_name} plan — ${months === 1 ? "1 month" : `${months} months`}` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  if (payment.payer_role !== "entrepreneur") return;
  const eff = await effectsOfPayment(payment.id); // PX
  await activatePaid(payment.payer_id, eff.upgradePlan ?? refId, payment.id);
  await afterPlanPayment(payment.payer_id, payment.id, eff.extraDays);
}
