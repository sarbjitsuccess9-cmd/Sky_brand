// Ready-made plans (the gallery). Source of truth for db/seeds/079_mlm_plan_templates.sql (generated from this file).
import { defaultParams } from "./params";
import type { Component, ComponentType, ParamValue, Plan, Rank, Rules } from "./types";

export type Template = { slug: string; name: string; family: "binary" | "unilevel" | "matrix" | "rank" | "hybrid" | "other"; goal: "recruit" | "retail" | "both"; summary: string; plan: Plan };

export const DEFAULT_RULES: Rules = { spillEligible: true, activePV: 500, placement: "auto", cycle: "monthly", repurchaseCounts: true };

export const STD_RANKS: Rank[] = [
  { name: "Silver", minGroupPV: 10000, minDirects: 3, minPersonalPV: 500, pct: 5, poolShares: 1, capDaily: 5000 },
  { name: "Gold", minGroupPV: 50000, minDirects: 5, minPersonalPV: 500, pct: 8, poolShares: 2, capDaily: 10000 },
  { name: "Diamond", minGroupPV: 250000, minDirects: 6, minPersonalPV: 1000, pct: 11, poolShares: 4, capDaily: 25000 },
  { name: "Crown", minGroupPV: 1000000, minDirects: 8, minPersonalPV: 1000, pct: 14, poolShares: 8, capDaily: 0 },
];

let seq = 0;
export const newId = (type: string) => `${type}-${(++seq).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
/** A component with defaults + overrides. */
export const comp = (type: ComponentType, params: Record<string, ParamValue> = {}, id?: string): Component => ({ id: id ?? newId(type), type, params: { ...defaultParams(type), ...params } });

const T = (slug: string, name: string, family: Template["family"], goal: Template["goal"], summary: string, components: Component[], opts: { ranks?: Rank[]; rules?: Partial<Rules> } = {}): Template => ({
  slug, name, family, goal, summary, plan: { components, ranks: opts.ranks ?? [], rules: { ...DEFAULT_RULES, ...opts.rules } },
});

export const TEMPLATES: Template[] = [
  T("classic-binary", "Classic 1:1 binary", "binary", "recruit", "Two legs. Every matched pair of volume pays 10%; what is left over waits on the stronger side.", [comp("binary", { pct: 10, reqLeft: 1, reqRight: 1, pairUnit: 100 }, "binary")]),
  T("binary-1-2", "Binary with a 1:2 opening pair", "binary", "recruit", "The first pair needs one leg double the other (1:2). After that every 1:1 pair pays 10%.", [comp("binary", { opening: "1:2", pct: 10, reqLeft: 1, reqRight: 1, pairUnit: 500 }, "binary")]),
  T("binary-2-1", "Binary with a 2:1 opening pair", "binary", "recruit", "Same idea with the opening ratio reversed. Rewards a strong first leg, then plain 1:1 matching.", [comp("binary", { opening: "2:1", pct: 8, reqLeft: 2, reqRight: 1, pairUnit: 500 }, "binary")]),
  T("binary-fixed-pair", "Fixed-pair binary with daily cap", "binary", "recruit", "Every 500 PV pair pays a flat ₹50, up to ₹2,500 a day. Simple to explain, easy to budget.", [comp("binary", { mode: "fixed", fixed: 50, pairUnit: 500, capDaily: 2500, capFlush: "carry" }, "binary")]),
  T("binary-daily-flush", "Daily flush-out binary", "binary", "recruit", "10% on matched volume and the unmatched side is flushed at every cycle close. Keeps payouts predictable.", [comp("binary", { pct: 10, carry: "none", capDaily: 5000 }, "binary")], { rules: { cycle: "daily" } }),
  T("binary-carry-forward", "Carry-forward binary", "binary", "recruit", "Nothing is ever lost: unmatched volume stays on the stronger leg until the weaker leg catches up.", [comp("binary", { pct: 8, carry: "forever", reqLeft: 1, reqRight: 1 }, "binary")]),
  T("unilevel-5", "5-level unilevel", "unilevel", "both", "Everyone you recruit stays on your front line. You earn 10%, 5%, 3%, 2%, 1% of five levels of orders.", [comp("unilevel", { levels: 5, pcts: [10, 5, 3, 2, 1] }, "unilevel")]),
  T("unilevel-compressed", "Compressed unilevel", "unilevel", "both", "Seven levels, but inactive members are skipped so active leaders are never paid less for a quiet team member.", [comp("unilevel", { levels: 7, pcts: [8, 4, 3, 2, 2, 1, 1], compress: true }, "unilevel")]),
  T("unilevel-unlock", "Unilevel with width-unlock", "unilevel", "both", "Levels open as you recruit: 2 directs unlock level 2, 3 unlock level 3, and so on.", [comp("unilevel", { levels: 5, pcts: [10, 5, 3, 2, 1], unlock: [0, 2, 3, 4, 5] }, "unilevel")]),
  T("unilevel-infinity", "Unilevel with infinity bonus", "unilevel", "both", "Three levels of income plus a 2% infinity bonus to the nearest leader above, however deep the team grows.", [comp("unilevel", { levels: 3, pcts: [8, 4, 2], infinityPct: 2, infinityRank: 2 }, "unilevel")], { ranks: STD_RANKS }),
  T("unilevel-reverse", "Reverse (inverted) unilevel", "unilevel", "retail", "The deeper the order, the bigger the share: 1% on level 1 up to 6% on level 5. Rewards long, healthy chains.", [comp("unilevel", { levels: 5, pcts: [1, 2, 3, 4, 6] }, "unilevel")]),
  T("matrix-3x3", "3×3 forced matrix", "matrix", "recruit", "Three wide, three deep. Spillover fills the rows and a full matrix pays a ₹1,500 cycle bonus.", [comp("matrix", { width: 3, depth: 3, pcts: [5, 3, 2], cycleBonus: 1500 }, "matrix")]),
  T("matrix-2x10", "2×10 company matrix", "matrix", "recruit", "Two wide, ten deep. A small slice of every order, from ten levels of the company line.", [comp("matrix", { width: 2, depth: 10, pcts: [3, 2, 2, 1, 1, 1, 1, 1, 1, 1], reentryPct: 0 }, "matrix")]),
  T("stairstep-breakaway", "Stair-step with breakaway", "rank", "both", "Climb Silver to Crown and earn the difference between your rank % and your team's. Leaders who break away pay a 3% override.", [comp("stairstep", { breakawayRank: 3, overridePct: 3, overrideGens: 2 }, "stairstep")], { ranks: STD_RANKS }),
  T("generation", "Generation plan", "rank", "both", "Earn on the volume of the leaders you built: 8% from your first generation of leaders, 4% from the next, 2% after.", [comp("generation", { gens: 3, pcts: [8, 4, 2], leaderRank: 1 }, "generation")], { ranks: STD_RANKS }),
  T("two-up", "2-up pass-up", "other", "recruit", "A member's first two sales go up to their sponsor; from the third sale on, they keep 20% themselves.", [comp("passup", { x: 2, pct: 20 }, "passup")]),
  T("monoline", "Monoline (single leg)", "other", "recruit", "One line, in order of joining. Each order pays 1% to the ten people who joined just before.", [comp("monoline", { n: 10, pct: 1 }, "monoline")]),
  T("binary-unilevel-hybrid", "Binary + unilevel hybrid", "hybrid", "both", "A 10% binary match for team builders plus 5% / 3% / 2% level income on repeat orders.", [comp("binary", { pct: 10, reqLeft: 1, reqRight: 1 }, "binary"), comp("unilevel", { levels: 3, pcts: [5, 3, 2] }, "unilevel")]),
  T("check-match", "Binary with check-match", "hybrid", "recruit", "Binary income plus a matching bonus: 20% of what your first-line members earn, then 10% and 5% down the line.", [comp("binary", { pct: 10, reqLeft: 1, reqRight: 1 }, "binary"), comp("matching", { levels: 3, pcts: [20, 10, 5] }, "matching")]),
  T("trinary", "Trinary", "binary", "recruit", "Three legs. When all three have volume, 9% is paid on the matched set.", [comp("trinary", { pct: 9, reqEach: 1 }, "trinary")]),
  T("repurchase-only", "Repurchase-only", "unilevel", "retail", "Built for products people re-order: 5% direct on a first order, then level income on every repeat order.", [comp("direct", { pct: 5 }, "direct"), comp("repurchase", { levels: 5, pcts: [5, 4, 3, 2, 1] }, "repurchase")]),
  T("global-pool", "Global turnover pool", "rank", "both", "10% direct bonus, and 3% of the whole company's volume is shared monthly by qualified ranks.", [comp("direct", { pct: 10 }, "direct"), comp("pool", { pct: 3, minRank: 1 }, "pool")], { ranks: STD_RANKS }),
  T("rank-capped-binary", "Rank-capped binary", "binary", "recruit", "A 10% binary where daily income is capped by rank: ₹5,000 for Silver up to no cap at Crown.", [comp("binary", { pct: 10, reqLeft: 1, reqRight: 1 }, "binary"), comp("rank_cap", {}, "rank_cap")], { ranks: STD_RANKS }),
  T("board", "Board / revolving", "other", "recruit", "Every 7 joiners fill a board. The member who started the board earns ₹2,000 and starts a new one.", [comp("board", { boardSize: 7, ownerPayout: 2000 }, "board")]),
  T("affiliate-hybrid", "Affiliate hybrid", "hybrid", "retail", "A 15% direct commission plus a 5% and 2% override on two levels. Light, fast, no leg-balancing.", [comp("direct", { pct: 15 }, "direct"), comp("unilevel", { levels: 2, pcts: [5, 2] }, "unilevel")]),
  T("fast-start", "Fast-start direct + 3 levels", "hybrid", "both", "20% on a recruit's first order in their first 30 days (10% after), then three levels of repeat income.", [comp("direct", { pct: 10, fastDays: 30, fastPct: 20 }, "direct"), comp("unilevel", { levels: 3, pcts: [5, 3, 2] }, "unilevel")]),
];

export const templateBySlug = (slug: string | null | undefined) => TEMPLATES.find((t) => t.slug === slug);
export const clonePlan = (p: Plan): Plan => JSON.parse(JSON.stringify(p));
