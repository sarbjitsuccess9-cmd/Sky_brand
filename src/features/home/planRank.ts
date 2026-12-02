// Plan tiers for feature gating (pure — safe in client and server code).
// Old plan ids map to the closest new tier so existing accounts keep working.
export const PLAN_RANK: Record<string, number> = {
  starter: 1,
  spark: 1,
  growth: 2,
  ignite: 2,
  accelerator: 3,
  ascend: 3,
  summit: 4,
  enterprise: 5,
  titan: 5,
  empire: 6,
};
export type PlanTier = "spark" | "ignite" | "ascend" | "summit" | "titan" | "empire";

export const planRank = (planId: string | null | undefined) => PLAN_RANK[String(planId ?? "")] ?? 0;

/** planAtLeast(me.subscription_plan, "summit") — true for Summit, Titan, Empire (and legacy Enterprise). */
export const planAtLeast = (planId: string | null | undefined, min: PlanTier) => planRank(planId) >= PLAN_RANK[min]!;

export const PLAN_LABEL: Record<PlanTier, string> = { spark: "Spark", ignite: "Ignite", ascend: "Ascend", summit: "Summit", titan: "Titan", empire: "Empire" };
