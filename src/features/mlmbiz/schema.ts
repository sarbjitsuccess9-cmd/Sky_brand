import { z } from "zod";

const paramVal = z.union([z.number(), z.boolean(), z.string().max(120), z.array(z.number()).max(30)]);
export const TYPES = ["binary", "trinary", "unilevel", "repurchase", "matrix", "direct", "matching", "stairstep", "generation", "passup", "monoline", "board", "pool", "rank_cap", "extra"] as const;
export const planSchema = z.object({
  components: z.array(z.object({ id: z.string().min(1).max(40), type: z.enum(TYPES), params: z.record(z.string().max(40), paramVal) })).max(20),
  ranks: z.array(z.object({ name: z.string().min(1).max(40), minGroupPV: z.number().min(0), minDirects: z.number().min(0).max(100), minPersonalPV: z.number().min(0), pct: z.number().min(0).max(60), poolShares: z.number().min(0).max(1000), capDaily: z.number().min(0) })).max(12),
  rules: z.object({ spillEligible: z.boolean(), activePV: z.number().min(0), placement: z.enum(["auto", "manual"]), cycle: z.enum(["daily", "weekly", "monthly"]), repurchaseCounts: z.boolean() }),
});
export const draftSchema = z.object({
  step: z.number().int().min(1).max(9).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  tagline: z.string().trim().max(200).optional(),
  goal: z.enum(["recruit", "retail", "both"]).optional(),
  capacity: z.number().int().min(10).max(1000000).optional(),
  features: z.array(z.enum(["auto_cycle", "priority_support", "launch_call"])).optional(),
  templateSlug: z.string().max(60).nullable().optional(),
  plan: planSchema.optional(),
});
export type DraftInput = z.infer<typeof draftSchema>;
