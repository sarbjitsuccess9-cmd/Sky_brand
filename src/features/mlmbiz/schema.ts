import { z } from "zod";
import { isComponentType } from "./engine/plugins";

const paramVal = z.union([z.number(), z.boolean(), z.string().max(120), z.array(z.number()).max(30)]);
/** Any registered component plugin (engine/plugins) is a valid type. */
export const componentType = z.string().refine(isComponentType, "Unknown component type");
const n0 = z.number().min(0);
const offerPayouts = z.object({ pairPayout: n0.optional(), spillPayout: n0.optional(), directBonus: n0.optional(), repurchasePct: n0.max(100).optional(), levelPcts: z.array(n0.max(100)).max(20).optional() });
export const offerSchema = z.object({
  id: z.string().min(1).max(40).regex(/^[a-z0-9_-]+$/i),
  kind: z.enum(["joining_pack", "subscription", "product", "free_join"]),
  name: z.string().min(1).max(120),
  price: n0,
  pv: n0,
  binaryValue: n0.optional(),
  cycle: z.enum(["monthly", "quarterly", "yearly"]).optional(),
  minAmount: n0.optional(),
  payouts: offerPayouts,
});
export const planSchema = z.object({
  components: z.array(z.object({ id: z.string().min(1).max(40), type: componentType.transform((t) => t as import("./engine/types").ComponentType), params: z.record(z.string().max(40), paramVal) })).max(24),
  ranks: z.array(z.object({
    name: z.string().min(1).max(40), minGroupPV: n0, minDirects: n0.max(1000), minPersonalPV: n0, pct: z.number().min(0).max(60), poolShares: n0.max(1000), capDaily: n0,
    minCycles: n0.optional(), minLegDirects: n0.max(1000).optional(), minActiveMonths: n0.max(1000).optional(), rewardCash: n0.optional(), boostPct: n0.max(200).optional(), capLift: n0.optional(),
  })).max(12),
  offers: z.array(offerSchema).max(30).optional(),
  // SkyPlan sections (validated in full by engine/planfile before they get here)
  volume: z.object({ basis: z.enum(["pv", "price", "binaryValue", "count", "expr"]), expr: z.string().max(400).optional() }).optional(),
  structure: z.record(z.string().max(30), z.unknown()).optional(),
  payoutRules: z.array(z.record(z.string().max(30), z.unknown())).max(60).optional(),
  labels: z.record(z.string().max(12), z.record(z.string().max(80), z.string().max(400))).optional(),
  rules: z.object({
    spillEligible: z.boolean(), activePV: n0, placement: z.enum(["auto", "manual"]), placeBy: z.enum(["extreme", "breadth"]).optional(), cycle: z.enum(["daily", "weekly", "monthly"]), repurchaseCounts: z.boolean(),
    minJoinAmount: n0.optional(), requireAutoship: z.boolean().optional(), capDailyAll: n0.optional(), capWeeklyAll: n0.optional(),
    payout: z.object({ adminChargePct: n0.max(50), tdsPct: n0.max(50), minWithdrawal: n0, payoutDay: z.number().int().min(0).max(28) }).optional(),
  }),
});
export const intakeSchema = z.object({
  revenueModel: z.enum(["joining", "subscription", "product", "free", "mixed"]),
  offers: z.array(offerSchema).max(30),
  minJoinAmount: n0,
  hasMinimumActivation: z.boolean(),
  activePVPerCycle: n0,
  expectedMembers: z.number().int().min(1).max(1000000),
  structures: z.array(componentType.transform((t) => t as import("./engine/types").ComponentType)).max(24),
  payoutRules: z.object({ adminChargePct: n0.max(50), tdsPct: n0.max(50), minWithdrawal: n0, payoutDay: z.number().int().min(0).max(28) }),
  weeklyCap: n0.optional(),
});
export const draftSchema = z.object({
  step: z.number().int().min(1).max(12).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  tagline: z.string().trim().max(200).optional(),
  goal: z.enum(["recruit", "retail", "both"]).optional(),
  capacity: z.number().int().min(10).max(1000000).optional(),
  features: z.array(z.enum(["auto_cycle", "priority_support", "launch_call"])).optional(),
  templateSlug: z.string().max(60).nullable().optional(),
  plan: planSchema.optional(),
  intake: intakeSchema.optional(),
});
export type DraftInput = z.infer<typeof draftSchema>;
