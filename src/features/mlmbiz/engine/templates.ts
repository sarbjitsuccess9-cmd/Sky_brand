// Ready-made plans (the gallery). Source of truth for db/seeds/079_mlm_plan_templates.sql (generated from this file).
import { defaultParams } from "./params";
import "./plugins/index";
import type { Component, ComponentType, Offer, ParamValue, Plan, Rank, Rules } from "./types";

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

const T = (slug: string, name: string, family: Template["family"], goal: Template["goal"], summary: string, components: Component[], opts: { ranks?: Rank[]; rules?: Partial<Rules>; offers?: Offer[]; volume?: Plan["volume"] } = {}): Template => ({
  slug, name, family, goal, summary, plan: { components, ranks: opts.ranks ?? [], rules: { ...DEFAULT_RULES, ...opts.rules }, ...(opts.offers ? { offers: opts.offers } : {}), ...(opts.volume ? { volume: opts.volume } : {}) },
});

const R = (name: string, o: Partial<Rank>): Rank => ({ name, minGroupPV: 0, minDirects: 0, minPersonalPV: 0, pct: 0, poolShares: 0, capDaily: 0, ...o });
export const CYCLE_RANKS: Rank[] = [R("Silver", { minCycles: 3, poolShares: 1 }), R("Gold", { minCycles: 6, poolShares: 2 }), R("Diamond", { minCycles: 12, poolShares: 4 })];
const pack = (id: string, name: string, price: number, pv: number, payouts: Offer["payouts"] = {}): Offer => ({ id, kind: "joining_pack", name, price, pv, payouts });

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

  T("cycle-binary-spill-ranks", "Cycle binary + spill + ranks", "binary", "recruit", "Every ID is ₹2,500 PV. Each cycle of 3 IDs (1:2 or 2:1, either leg bigger) pays ₹500, every spill ID pays ₹100 once 1 left + 1 right have joined, unmatched IDs carry, and ₹80,000 a week is the cap. Silver at 3 cycles, Gold at 6, Diamond at 12.", [
    comp("binary", { mode: "cycle", cycleRatio: "1:2", pairUnit: 2500, fixed: 500, reqLeft: 0, reqRight: 0, carry: "forever" }, "binary"),
    comp("spill", { mode: "fixed", fixed: 100, startLeft: 1, startRight: 1, depth: 99 }, "spill"),
  ], { ranks: CYCLE_RANKS, rules: { activePV: 0, cycle: "weekly", repurchaseCounts: false, capWeeklyAll: 80000 }, offers: [pack("pack-2500", "ID — ₹2,500", 2500, 2500)] }),
  T("packs-own-payouts", "Tiered packs with their own payouts", "binary", "recruit", "Pack A (₹2,500 PV) pays ₹500 a cycle and ₹100 per spill ID; Pack B (₹5,000 PV) pays ₹1,100 a cycle and ₹250 per spill ID. Each pack carries its own numbers.", [
    comp("binary", { mode: "cycle", cycleRatio: "1:2", pairUnit: 2500, fixed: 500, carry: "forever", reqLeft: 0, reqRight: 0 }, "binary"),
    comp("spill", { fixed: 100, startLeft: 1, startRight: 1 }, "spill"),
  ], { ranks: CYCLE_RANKS, rules: { activePV: 0, cycle: "weekly", repurchaseCounts: false }, offers: [pack("pack-a", "Pack A", 2500, 2500, { pairPayout: 500, spillPayout: 100 }), pack("pack-b", "Pack B", 5000, 5000, { pairPayout: 1100, spillPayout: 250 })] }),
  T("subscription-unilevel", "Subscription + unilevel", "unilevel", "retail", "Members subscribe at ₹999 a month. Every renewal pays 8% / 4% / 3% / 2% / 1% up five levels, and the sponsor earns ₹100 for each new subscriber. Autoship keeps members earning.", [
    comp("direct", { pct: 0, fixed: 100, firstOnly: true }, "direct"),
    comp("unilevel", { levels: 5, pcts: [8, 4, 3, 2, 1], requireActive: true }, "unilevel"),
  ], { rules: { activePV: 999, requireAutoship: true, minJoinAmount: 999 }, offers: [{ id: "sub-monthly", kind: "subscription", name: "Monthly plan", price: 999, pv: 999, cycle: "monthly", payouts: {} }] }),
  T("joining-matrix", "Joining pack + forced matrix", "matrix", "recruit", "A ₹1,500 joining pack. Spillover fills a 3×5 matrix, 6% / 3% / 2% / 1% / 1% per level, and a full matrix pays ₹1,000.", [
    comp("matrix", { width: 3, depth: 5, pcts: [6, 3, 2, 1, 1], cycleBonus: 1000, requireActive: false }, "matrix"),
  ], { rules: { activePV: 0, minJoinAmount: 1500 }, offers: [pack("join-1500", "Joining pack", 1500, 1500)] }),
  T("binary-subscription", "Binary + subscription repurchase", "hybrid", "both", "Join with a ₹3,000 pack, stay with a ₹500 monthly subscription. Binary pays 10% on matched volume; renewals feed the legs and pay 5% / 3% / 2% down three levels.", [
    comp("binary", { mode: "percent", pct: 10, reqLeft: 1, reqRight: 1, pairUnit: 500 }, "binary"),
    comp("repurchase", { levels: 3, pcts: [5, 3, 2] }, "repurchase"),
  ], { rules: { activePV: 500, repurchaseCounts: true, requireAutoship: false }, offers: [pack("pack-3000", "Joining pack", 3000, 3000), { id: "sub-500", kind: "subscription", name: "Monthly refill", price: 500, pv: 500, cycle: "monthly", payouts: {} }] }),
  T("free-join-products", "Free join, product-sales plan", "unilevel", "retail", "Joining is free. Sellers earn a 20% margin on what their customers buy, 5% / 3% / 2% on three levels of team purchases, and a turnover slab bonus at the month's close.", [
    comp("retail", { pct: 20 }, "retail"),
    comp("unilevel", { levels: 3, pcts: [5, 3, 2], requireActive: true }, "unilevel"),
    comp("slab", { tiers: 3, thresholds: [20000, 100000, 500000], pcts: [1, 2, 3], basis: "group" }, "slab"),
  ], { rules: { activePV: 500, minJoinAmount: 0 }, offers: [{ id: "free", kind: "free_join", name: "Free membership", price: 0, pv: 0, payouts: {} }, { id: "starter-kit", kind: "product", name: "Starter product kit", price: 1999, pv: 1999, payouts: {} }] }),
  T("pack-1-2-then-1-1", "Pack: 1:2 opening pair, then 1:1 pairs", "binary", "recruit", "One ₹2,500 pack. The FIRST pair needs 1:2 (whichever leg is the double) and uses up those 3 IDs; every later pair is 1:1. Each pair pays a flat ₹500. ₹100 direct income for every ID you recruit yourself, plus ₹50 spill for each direct recruit after your first two. Nothing is paid until a pair has been made — then everything you earned is released.", [
    comp("binary", { mode: "fixed", opening: "1:2", pairUnit: 2500, fixed: 500, reqLeft: 0, reqRight: 0, carry: "forever" }, "binary"),
    comp("direct", { pct: 0, fixed: 100, firstOnly: true, requires: "pair_made", gateHold: true, requireActive: false }, "direct"),
    comp("spill", { spillKind: "own_directs_after", afterDirects: 2, mode: "fixed", fixed: 50, requires: "pair_made", gateHold: true, requireActive: false }, "spill"),
  ], { rules: { activePV: 0, cycle: "weekly", repurchaseCounts: false, spillEligible: true }, offers: [pack("pack-2500", "ID — ₹2,500", 2500, 2500)] }),
  T("upline-levels-flex", "Flexible upline levels (₹ or %, unlimited depth)", "unilevel", "both", "Level 1 pays ₹100 flat (direct income), level 2 pays 5%, levels 3 onwards pay 2% for ever — each level can have its own ₹ or %, its own condition, and the last level repeats without limit.", [
    comp("upline_levels", { line: "sponsor", levels: 3, modes: [1, 0, 0], values: [100, 5, 2], gates: [0, 0, 0], directIncome: true, repeatLast: true, events: "first", requireActive: false }, "upline_levels"),
  ], { rules: { activePV: 0 }, offers: [pack("pack-2500", "ID — ₹2,500", 2500, 2500)] }),
  T("member-count-binary", "Binary by member count (1:2 / 2:1, flat ₹ per pair)", "binary", "recruit", "Legs count PEOPLE, not money: every new member is one unit whatever pack they buy. One member on one leg + two on the other make a pair (either leg may be the double) and pay a flat ₹300; the same again for ever. ₹300 direct income per ID you recruit. 7 members on one leg and 14 on the other = 7 pairs, whatever order they joined in.", [
    comp("binary", { mode: "count", pairRatios: "1:2", fixed: 300, reqLeft: 0, reqRight: 0, carry: "forever", capWeekly: 80000 }, "binary"),
    comp("direct", { pct: 0, fixed: 300, firstOnly: true, requireActive: false }, "direct"),
  ], { rules: { activePV: 0, cycle: "weekly", repurchaseCounts: false, spillEligible: true }, offers: [{ id: "pack-2500", kind: "joining_pack", name: "Joining Pack 2500", price: 2500, pv: 2500, binaryValue: 100, payouts: {} }], volume: { basis: "count" } }),
  T("sky-products-money-legs", "Money legs by product (binary value, direct, spill)", "binary", "recruit", "Each product has a price, a binary value, a direct income and a spill income. Legs count MONEY (binary values), not people. The first pair is 1:2 by money (either leg the double), every later pair 1:1; leftovers carry. Every ID you recruit pays you its product's direct amount; after your first two directs every further direct pays its product's spill amount (once the first pair exists).", [
    comp("binary", { mode: "money", pairRatios: "1:2,1:1", openingDouble: "stronger", payPct: 100, fixed: 0, reqLeft: 0, reqRight: 0, carry: "forever" }, "binary"),
    comp("direct", { pct: 0, fixed: 0, firstOnly: true, requireActive: false }, "direct"),
    comp("spill", { spillKind: "own_directs_after", afterDirects: 2, mode: "fixed", fixed: 0, requires: "pair_made", gateHold: true, requireActive: false }, "spill"),
  ], { rules: { activePV: 0, cycle: "monthly", repurchaseCounts: false, spillEligible: true }, offers: [
    { id: "p1", kind: "product", name: "Product 1", price: 2800, pv: 2800, binaryValue: 500, payouts: { directBonus: 100, spillPayout: 100 } },
    { id: "p2", kind: "product", name: "Product 2", price: 4800, pv: 4800, binaryValue: 800, payouts: { directBonus: 200, spillPayout: 200 } },
  ], volume: { basis: "binaryValue" } }),
];

export const templateBySlug = (slug: string | null | undefined) => TEMPLATES.find((t) => t.slug === slug);
export const clonePlan = (p: Plan): Plan => JSON.parse(JSON.stringify(p));
