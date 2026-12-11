// SkyPlan v1 — the plan definition file. One transparent JSON file that describes a whole plan: structure, what counts as leg volume,
// products, payout rules, ranks, payout settings and labels. Strict: unknown fields are errors (with a "did you mean" hint).
// Keys starting with "_" are comments (ignored everywhere) — the downloadable template uses "_help".
import { z } from "zod";

export const SKYPLAN_VERSION = 1;
const n0 = z.number().min(0);
const int = z.number().int();
const unlimited = z.union([int.min(1), z.literal("unlimited")]);
const id = z.string().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, "letters, digits, - and _ only");
const expr = z.string().min(1).max(400);
const param = z.union([z.number(), z.boolean(), z.string().max(400), z.array(z.number()).max(40)]);

export const capsSchema = z.object({ daily: n0.optional(), weekly: n0.optional(), cycle: n0.optional(), total: n0.optional() }).strict();
export const gateSchema = z.object({ requires: z.enum(["none", "pair_made", "legs_directs", "rank"]).optional(), directs: n0.max(1000).optional(), rank: int.min(1).max(12).optional(), hold: z.boolean().optional() }).strict();

export const structureSchema = z.object({
  legs: z.union([int.min(1).max(3), z.literal("none")]),
  legWidth: z.array(unlimited).max(3).optional(),
  maxDepth: unlimited.optional(),
  placement: z.enum(["breadth", "extreme", "balance", "manual", "custom"]).optional(),
  overflow: z.enum(["spill", "reject"]).optional(),
  visibility: z.object({ levelsDown: z.union([int.min(0).max(99), z.literal("all")]).optional(), levelsUp: z.union([int.min(0).max(99), z.literal("all")]).optional(), showNames: z.boolean().optional(), showVolumes: z.boolean().optional() }).strict().optional(),
  display: z.object({ orientation: z.enum(["down", "up"]).optional(), legColors: z.array(z.string().max(24)).max(3).optional(), nodeLabel: z.string().max(80).optional() }).strict().optional(),
}).strict();

export const volumeSchema = z.object({
  basis: z.enum(["pv", "price", "binaryValue", "count", "expr"]),
  expr: expr.optional(),
  legMin: z.array(n0).max(3).optional(),
  requireDirects: z.object({ left: n0.max(100).optional(), right: n0.max(100).optional() }).strict().optional(),
  pairRatios: z.array(z.string().regex(/^\d+:\d+$/, "write a ratio like 1:2")).max(10).optional(),
  firstPairDouble: z.enum(["stronger", "weaker"]).optional(),
  pay: z.object({ pct: n0.max(100).optional(), fixed: n0.optional(), on: z.enum(["small", "large"]).optional() }).strict().optional(),
  carry: z.enum(["forever", "limited", "none"]).optional(),
  carryMax: n0.optional(),
  capFlush: z.enum(["carry", "flush"]).optional(),
  caps: capsSchema.optional(),
}).strict();

export const offerSchema = z.object({
  id, name: z.string().min(1).max(120),
  kind: z.enum(["joining_pack", "subscription", "product", "free_join"]).optional(),
  price: n0, pv: n0.optional(), binaryValue: n0.optional(),
  directIncome: n0.optional(), spillIncome: n0.optional(), repurchasePct: n0.max(100).optional(), levelPcts: z.array(n0.max(100)).max(30).optional(), pairPayout: n0.optional(),
  cycle: z.enum(["monthly", "quarterly", "yearly"]).optional(), minAmount: n0.optional(),
  incomes: z.array(z.object({ name: z.string().min(1).max(80), amount: n0, to: z.enum(["sponsor", "self"]).optional() }).strict()).max(10).optional(),
}).strict();

export const payoutSchema = z.object({ use: z.string().min(1).max(40), id: id.optional(), name: z.string().max(80).optional(), params: z.record(z.string().max(40), param).optional() }).strict();

const whoLevels = z.union([int.min(1).max(99), z.literal("all"), z.tuple([int.min(1).max(99), int.min(1).max(99)])]);
export const whoSchema = z.union([
  z.enum(["sponsor", "self", "buyer", "placement_parent"]),
  z.object({ line: z.enum(["sponsor", "placement"]), levels: whoLevels.optional(), nth: int.min(1).max(99).optional() }).strict(),
  z.object({ leg: z.enum(["left", "middle", "right"]), levels: whoLevels.optional() }).strict(),
  z.object({ rank: int.min(1).max(12) }).strict(),
]);
export const amountSchema = z.object({
  fixed: n0.optional(), pct: n0.max(1000).optional(), of: z.string().max(400).optional(),
  table: z.record(z.string().max(40), n0).optional(),
  levels: z.array(z.object({ pct: n0.max(1000).optional(), fixed: n0.optional() }).strict()).max(99).optional(),
  repeatLast: z.boolean().optional(), expr: expr.optional(),
}).strict();
export const ruleSchema = z.object({
  id, name: z.string().max(80).optional(),
  on: z.enum(["join", "order", "renewal", "repeat", "cycle_close", "rank_up", "milestone"]),
  who: whoSchema, amount: amountSchema,
  if: expr.optional(), gate: gateSchema.optional(), directOnly: z.boolean().optional(), products: z.array(z.string().max(40)).max(40).optional(),
  nthDirect: z.object({ atLeast: int.min(1).optional(), atMost: int.min(1).optional() }).strict().optional(),
  caps: capsSchema.optional(), once: z.boolean().optional(), milestone: n0.optional(), rank: int.min(1).max(12).optional(),
}).strict();

export const rankSchema = z.object({
  name: z.string().min(1).max(40), minGroupPV: n0.optional(), minDirects: n0.max(1000).optional(), minPersonalPV: n0.optional(), pct: n0.max(60).optional(), poolShares: n0.max(1000).optional(), capDaily: n0.optional(),
  minCycles: n0.optional(), minLegDirects: n0.max(1000).optional(), minActiveMonths: n0.max(1000).optional(), rewardCash: n0.optional(), boostPct: n0.max(200).optional(), capLift: n0.optional(),
}).strict();

export const settingsSchema = z.object({
  activePV: n0.optional(), cycle: z.enum(["daily", "weekly", "monthly"]).optional(), placement: z.enum(["auto", "manual"]).optional(), placeBy: z.enum(["extreme", "breadth"]).optional(),
  spillEligible: z.boolean().optional(), repurchaseCounts: z.boolean().optional(), minJoinAmount: n0.optional(), requireAutoship: z.boolean().optional(),
  capDailyAll: n0.optional(), capWeeklyAll: n0.optional(),
}).strict();
export const payoutSettingsSchema = z.object({ adminChargePct: n0.max(50).optional(), tdsPct: n0.max(50).optional(), minWithdrawal: n0.optional(), payoutDay: int.min(0).max(28).optional() }).strict();

export const skyPlanSchema = z.object({
  skyplan: z.literal(SKYPLAN_VERSION),
  name: z.string().max(120).optional(),
  structure: structureSchema.optional(),
  volume: volumeSchema.optional(),
  offers: z.array(offerSchema).max(40).optional(),
  payouts: z.array(payoutSchema).max(30).optional(),
  rules: z.array(ruleSchema).max(60).optional(),
  ranks: z.array(rankSchema).max(12).optional(),
  settings: settingsSchema.optional(),
  payout: payoutSettingsSchema.optional(),
  labels: z.record(z.string().max(12), z.record(z.string().max(80), z.string().max(400))).optional(),
}).strict();

export type SkyPlan = z.infer<typeof skyPlanSchema>;
export type SkyRule = z.infer<typeof ruleSchema>;
/** The published JSON Schema (draft 2020-12) of the file, for editors and validators outside Sky. */
export const skyPlanJsonSchema = () => z.toJSONSchema(skyPlanSchema);
