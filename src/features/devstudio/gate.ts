import "server-only";
import { one } from "@/lib/db";
import { PLAN_LABEL, planAtLeast, type PlanTier } from "@/features/home/planRank";
import { getSectionRules, getTemplateRule } from "./queries";

// Free / paid gates set in Admin → Developer. Nothing already in use is taken away: a store keeps the design and parts it has now.
const tier = (p: string | null): PlanTier => (p && p in PLAN_LABEL ? (p as PlanTier) : "spark");

async function planOf(uid: number): Promise<string | null> {
  const r = await one<{ sky_plan: string | null }>("SELECT sky_plan FROM eb_vendor_list WHERE id = ?", [uid]).catch(() => null);
  return r?.sky_plan ?? null;
}

/** An error sentence when the owner may not pick this design / switch on these parts yet, else null. */
export async function storefrontGate(uid: number, opts: { template?: string; currentTemplate?: string; enabled?: string[]; wasEnabled?: string[] }): Promise<string | null> {
  const plan = await planOf(uid);
  if (opts.template && opts.template !== opts.currentTemplate) {
    const r = await getTemplateRule(opts.template);
    if (r.paid && !planAtLeast(plan, tier(r.minPlan))) return `This design is part of the ${PLAN_LABEL[tier(r.minPlan)]} plan and above. Upgrade from Billing to use it.`;
  }
  if (opts.enabled?.length) {
    const rules = await getSectionRules();
    const before = new Set(opts.wasEnabled ?? []);
    for (const t of opts.enabled) {
      const r = (rules as Record<string, { paid: boolean; minPlan: string | null } | undefined>)[t];
      if (r?.paid && !before.has(t) && !planAtLeast(plan, tier(r.minPlan))) return `The “${t}” part is part of the ${PLAN_LABEL[tier(r.minPlan)]} plan and above.`;
    }
  }
  return null;
}
