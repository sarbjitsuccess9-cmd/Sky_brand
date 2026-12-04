import "server-only";
import { activatePaid, cyclePrice, CYCLES, getSalePlan, isCycle, PLAN_GST } from "@/features/engine/billing/plan";
import type { PaidPayment, Quote } from "../types";

// purpose "subscription_cycle": refId = "<plan_id>:<monthly|halfyearly|yearly>". The price comes from the plan + cycle, never the browser.
function parse(refId: string) {
  const [planId, cycle] = refId.split(":");
  return planId && isCycle(cycle) ? { planId, cycle } : null;
}

export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null> {
  const r = parse(refId);
  if (!r || payer.role !== "entrepreneur") return null;
  const plan = await getSalePlan(r.planId);
  if (!plan || plan.contact_only || plan.plan_price <= 0) return null;
  const p = cyclePrice(plan.plan_price, r.cycle);
  return { amount: p.amount, gstPercent: PLAN_GST, description: `${plan.plan_name} plan — ${p.months === 1 ? "1 month" : `${p.months} months`} (${CYCLES[r.cycle].label.toLowerCase()})` };
}

export default async function fulfil(refId: string, payment: PaidPayment): Promise<void> {
  const r = parse(refId);
  if (!r || payment.payer_role !== "entrepreneur") return;
  await activatePaid(payment.payer_id, r.planId, payment.id, CYCLES[r.cycle].months);
}
