// Parameter catalogue: drives the builder forms AND supplies the defaults the evaluators fall back to. Pure data.
import { PARAM_DEFS as REG_DEFS, TYPE_LABEL as REG_LABEL } from "./plugins/registry";
import type { Component, ComponentType, ParamValue } from "./types";

export type ParamDef = {
  key: string;
  label: string;
  kind: "number" | "percent" | "money" | "bool" | "select" | "list" | "text";
  group: "core" | "qual" | "caps";
  help?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  lenKey?: string; // list length comes from this numeric param
  showIf?: { key: string; in: string[] }; // show only when another param has one of these values (editor hint)
  def: ParamValue;
};

/** Qualification gate: add to any earning component. Earnings can be kept and paid once the member qualifies. */
export const GATE: ParamDef[] = [
  { key: "requires", label: "Needs before it pays", kind: "select", group: "qual", def: "none", options: [{ value: "none", label: "Nothing" }, { value: "pair_made", label: "A pair has been made (opening pair done)" }, { value: "legs_directs", label: "Directs on each leg" }, { value: "rank", label: "A rank" }], help: "The member earns this only once the requirement is met." },
  { key: "gateDirects", label: "Directs needed on each leg", kind: "number", group: "qual", min: 0, max: 20, def: 1, showIf: { key: "requires", in: ["legs_directs"] } },
  { key: "gateRank", label: "Rank needed (number)", kind: "number", group: "qual", min: 1, max: 12, def: 1, showIf: { key: "requires", in: ["rank"] } },
  { key: "gateHold", label: "Keep earnings until they qualify", kind: "bool", group: "qual", def: true, showIf: { key: "requires", in: ["pair_made", "legs_directs", "rank"] }, help: "On: what they earn before qualifying is paid the moment they qualify. Off: it is lost." },
];
const CAPS: ParamDef[] = [
  { key: "capDaily", label: "Daily cap per member", kind: "money", group: "caps", min: 0, step: 100, def: 0, help: "Most a member can earn from this bonus in a day. 0 = no cap." },
  { key: "capWeekly", label: "Weekly cap per member", kind: "money", group: "caps", min: 0, step: 500, def: 0, help: "0 = no cap." },
  { key: "capCycle", label: "Cycle cap per member", kind: "money", group: "caps", min: 0, step: 1000, def: 0, help: "Per cycle (see Rules). 0 = no cap." },
];
const ACTIVE: ParamDef = { key: "requireActive", label: "Only pay members who are active", kind: "bool", group: "qual", def: true, help: "Active = bought the minimum personal PV this cycle." };
const CARRY: ParamDef[] = [
  { key: "carry", label: "Unmatched volume", kind: "select", group: "caps", def: "forever", options: [{ value: "forever", label: "Carry forward for ever" }, { value: "limited", label: "Carry up to a limit" }, { value: "none", label: "Flush at cycle close" }] },
  { key: "carryMax", label: "Carry limit (PV per leg)", kind: "number", group: "caps", min: 0, step: 500, def: 5000, help: "Only used when carry is limited." },
];

/** Parameter catalogue by component type (built-ins are declared here; plugins add theirs when registered). */
export const PARAM_DEFS = REG_DEFS;
Object.assign(PARAM_DEFS, {
  binary: [
    { key: "mode", label: "Payout type", kind: "select", group: "core", def: "percent", options: [{ value: "percent", label: "% of matched volume" }, { value: "fixed", label: "Fixed ₹ per pair" }, { value: "cycle", label: "Ratio cycles (a:b IDs) — every cycle pays" }, { value: "money", label: "Money legs (binary value, ratio by money)" }, { value: "count", label: "Member count (1 member = 1 unit, any ratio like 1:2 / 2:1)" }] },
    { key: "opening", label: "First pair needs", kind: "select", group: "core", def: "1:1", showIf: { key: "mode", in: ["percent", "fixed"] }, options: [{ value: "1:1", label: "1:1 (same as every pair)" }, { value: "1:2", label: "1:2 (one side double)" }, { value: "2:1", label: "2:1 (one side double)" }], help: "Opening pair rule. Either leg may be the bigger one." },
    { key: "openingPays", label: "The first pair pays", kind: "select", group: "core", def: "same", showIf: { key: "mode", in: ["percent", "fixed", "count"] }, options: [{ value: "same", label: "The same as every pair" }, { value: "none", label: "Nothing — it only qualifies the member" }, { value: "custom", label: "A different amount" }], help: "Choose “Nothing” if the first pair should only unlock the plan and bonus starts from the second pair. The first pair's IDs are used up either way." },
    { key: "openingFixed", label: "First pair pays ₹", kind: "money", group: "core", min: 0, step: 50, def: 0, showIf: { key: "openingPays", in: ["custom"] } },
    { key: "pairRatios", label: "Ratio of each pair by money (first, then next… last repeats)", kind: "text", group: "core", def: "1:2,1:1", showIf: { key: "mode", in: ["money", "count"] }, help: "\"1:2,1:1\" = the first pair 1:2 (either leg the double), every later pair 1:1." },
    { key: "openingDouble", label: "In the first pair the double is", kind: "select", group: "core", def: "stronger", showIf: { key: "mode", in: ["money"] }, options: [{ value: "stronger", label: "the stronger leg" }, { value: "weaker", label: "the weaker leg" }] },
    { key: "payOn", label: "A pair pays on the money of its", kind: "select", group: "core", def: "small", showIf: { key: "mode", in: ["money"] }, options: [{ value: "small", label: "small side (e.g. the 1 of 1:2)" }, { value: "large", label: "large side (e.g. the 2 of 1:2)" }], help: "For 1:1 pairs both sides are equal." },
    { key: "payPct", label: "% of the matched money paid", kind: "percent", group: "core", min: 0, max: 100, step: 1, def: 100, showIf: { key: "mode", in: ["money"] }, help: "Used when ₹ per pair is 0." },
    { key: "minLeft", label: "Value the left leg needs before anything pays", kind: "money", group: "qual", min: 0, step: 100, def: 0, showIf: { key: "mode", in: ["money"] } },
    { key: "minRight", label: "Value the right leg needs before anything pays", kind: "money", group: "qual", min: 0, step: 100, def: 0, showIf: { key: "mode", in: ["money"] } },
    { key: "cycleRatio", label: "One cycle needs (IDs a:b)", kind: "select", group: "core", def: "1:2", showIf: { key: "mode", in: ["cycle"] }, options: [{ value: "1:1", label: "1:1 — 2 IDs" }, { value: "1:2", label: "1:2 or 2:1 — 3 IDs (either leg bigger)" }, { value: "1:3", label: "1:3 or 3:1 — 4 IDs" }, { value: "2:3", label: "2:3 or 3:2 — 5 IDs" }], help: "Every cycle takes a IDs from one leg and b from the other — whichever leg is bigger. Leftovers carry." },
    { key: "pct", label: "% of matched / cycle volume", kind: "percent", group: "core", min: 0, max: 50, step: 0.5, def: 10, help: "In cycle mode used only when ₹ per cycle is 0." },
    { key: "fixed", label: "₹ per pair / per cycle", kind: "money", group: "core", min: 0, step: 10, def: 100, showIf: { key: "mode", in: ["fixed", "cycle", "money", "count"] } },
    { key: "pairUnit", label: "PV that makes one pair / one ID", kind: "number", group: "core", min: 1, step: 50, def: 500 },
    { key: "reqLeft", label: "Direct members needed on the left", kind: "number", group: "qual", min: 0, max: 10, def: 1 },
    { key: "reqRight", label: "Direct members needed on the right", kind: "number", group: "qual", min: 0, max: 10, def: 1 },
    { key: "minPV", label: "Personal PV needed in the cycle", kind: "number", group: "qual", min: 0, step: 100, def: 0 },
    { key: "capFlush", label: "Volume above the cap", kind: "select", group: "caps", def: "carry", options: [{ value: "carry", label: "Stays as carry" }, { value: "flush", label: "Is flushed" }] },
    ...CAPS,
    ...CARRY,
  ],
  trinary: [
    { key: "pct", label: "% of matched volume", kind: "percent", group: "core", min: 0, max: 50, step: 0.5, def: 9 },
    { key: "reqEach", label: "Direct members needed in each leg", kind: "number", group: "qual", min: 0, max: 5, def: 1 },
    { key: "minPV", label: "Personal PV needed in the cycle", kind: "number", group: "qual", min: 0, step: 100, def: 0 },
    ...CAPS.slice(0, 2),
    ...CARRY,
  ],
  unilevel: [
    { key: "levels", label: "Levels paid", kind: "number", group: "core", min: 1, max: 15, def: 5 },
    { key: "pcts", label: "% paid at each level", kind: "list", group: "core", lenKey: "levels", min: 0, max: 40, step: 0.5, def: [10, 5, 3, 2, 1] },
    { key: "compress", label: "Skip inactive members (compression)", kind: "bool", group: "qual", def: false, help: "Inactive members are skipped so their level goes to the next active upline." },
    ACTIVE,
    { key: "unlock", label: "Direct members needed to unlock each level", kind: "list", group: "qual", lenKey: "levels", min: 0, max: 20, step: 1, def: [0, 0, 0, 0, 0], help: "Level 3 needing 3 directs = width unlock." },
    { key: "infinityPct", label: "Infinity bonus %", kind: "percent", group: "core", min: 0, max: 10, step: 0.5, def: 0, help: "Extra % to the nearest leader beyond the last level, however deep." },
    { key: "infinityRank", label: "Infinity leader rank (number)", kind: "number", group: "core", min: 0, max: 10, def: 1 },
    ...CAPS,
  ],
  repurchase: [
    { key: "levels", label: "Levels paid", kind: "number", group: "core", min: 1, max: 15, def: 5 },
    { key: "pcts", label: "% of repeat orders at each level", kind: "list", group: "core", lenKey: "levels", min: 0, max: 40, step: 0.5, def: [5, 4, 3, 2, 1] },
    { key: "compress", label: "Skip inactive members", kind: "bool", group: "qual", def: true },
    ACTIVE,
    ...CAPS,
  ],
  matrix: [
    { key: "width", label: "Width (people directly under a member)", kind: "number", group: "core", min: 2, max: 6, def: 3 },
    { key: "depth", label: "Depth (levels)", kind: "number", group: "core", min: 1, max: 12, def: 3 },
    { key: "pcts", label: "% paid at each level", kind: "list", group: "core", lenKey: "depth", min: 0, max: 40, step: 0.5, def: [5, 3, 2] },
    { key: "cycleBonus", label: "Cycle bonus when the matrix fills (₹)", kind: "money", group: "core", min: 0, step: 100, def: 0 },
    { key: "reentryPct", label: "Auto re-entry: % of cycle bonus kept for the new position", kind: "percent", group: "caps", min: 0, max: 100, step: 5, def: 0 },
    ACTIVE,
    ...CAPS,
  ],
  direct: [
    { key: "pct", label: "% of the recruit's volume", kind: "percent", group: "core", min: 0, max: 50, step: 0.5, def: 10 },
    { key: "fixed", label: "Fixed ₹ per new recruit", kind: "money", group: "core", min: 0, step: 50, def: 0 },
    { key: "firstOnly", label: "Pay only on the first order", kind: "bool", group: "core", def: true },
    { key: "fastDays", label: "Fast-start window (days, 0 = off)", kind: "number", group: "core", min: 0, max: 90, def: 0 },
    { key: "fastPct", label: "Fast-start %", kind: "percent", group: "core", min: 0, max: 60, step: 0.5, def: 15 },
    ACTIVE,
    ...CAPS,
  ],
  matching: [
    { key: "levels", label: "Generations matched", kind: "number", group: "core", min: 1, max: 10, def: 3 },
    { key: "pcts", label: "% of their earnings at each generation", kind: "list", group: "core", lenKey: "levels", min: 0, max: 50, step: 1, def: [20, 10, 5] },
    { key: "minRank", label: "Rank needed to receive (number)", kind: "number", group: "qual", min: 0, max: 10, def: 0 },
    ACTIVE,
    ...CAPS,
  ],
  stairstep: [
    { key: "breakawayRank", label: "Breakaway rank (number, 0 = off)", kind: "number", group: "core", min: 0, max: 10, def: 3, help: "A leader at this rank breaks away from the member above." },
    { key: "overridePct", label: "Override % on a breakaway leader's group", kind: "percent", group: "core", min: 0, max: 20, step: 0.5, def: 3 },
    { key: "overrideGens", label: "Override generations", kind: "number", group: "core", min: 1, max: 5, def: 2 },
    ACTIVE,
    ...CAPS,
  ],
  generation: [
    { key: "gens", label: "Generations paid", kind: "number", group: "core", min: 1, max: 8, def: 3 },
    { key: "pcts", label: "% at each generation", kind: "list", group: "core", lenKey: "gens", min: 0, max: 30, step: 0.5, def: [8, 4, 2] },
    { key: "leaderRank", label: "Leader rank (number)", kind: "number", group: "qual", min: 1, max: 10, def: 1, help: "A new generation starts at every member holding this rank or above." },
    ACTIVE,
    ...CAPS,
  ],
  passup: [
    { key: "x", label: "Sales passed up (2 = 2-up)", kind: "number", group: "core", min: 1, max: 5, def: 2 },
    { key: "pct", label: "% of the recruit's volume", kind: "percent", group: "core", min: 0, max: 50, step: 0.5, def: 20 },
    { key: "fixed", label: "Or fixed ₹ per pass-up", kind: "money", group: "core", min: 0, step: 50, def: 0 },
    ACTIVE,
    ...CAPS,
  ],
  monoline: [
    { key: "n", label: "Members above you in the line who earn", kind: "number", group: "core", min: 1, max: 50, def: 10 },
    { key: "pct", label: "% each earns", kind: "percent", group: "core", min: 0, max: 10, step: 0.1, def: 1 },
    { key: "onlyFirst", label: "Pay only on joining orders", kind: "bool", group: "core", def: false },
    ACTIVE,
    ...CAPS,
  ],
  board: [
    { key: "boardSize", label: "Members that fill a board", kind: "number", group: "core", min: 3, max: 31, def: 7 },
    { key: "ownerPayout", label: "Board owner payout (₹)", kind: "money", group: "core", min: 0, step: 100, def: 2000 },
    { key: "ownerPct", label: "+ % of the board's joining volume", kind: "percent", group: "core", min: 0, max: 50, step: 1, def: 0 },
    ...CAPS.slice(2),
  ],
  pool: [
    { key: "pct", label: "% of company volume in the pool", kind: "percent", group: "core", min: 0, max: 15, step: 0.5, def: 3 },
    { key: "minRank", label: "Lowest rank that shares (number)", kind: "number", group: "qual", min: 1, max: 10, def: 1 },
    ACTIVE,
  ],
  rank_cap: [],
  spill: [
    { key: "spillKind", label: "Spill means", kind: "select", group: "core", def: "placed_by_others", options: [{ value: "placed_by_others", label: "IDs recruited by someone else but placed under me" }, { value: "own_directs_after", label: "My own directs after the first few" }], help: "Choose which IDs count as spill." },
    { key: "afterDirects", label: "Pays after this many direct recruits", kind: "number", group: "core", min: 0, max: 50, def: 2, showIf: { key: "spillKind", in: ["own_directs_after"] }, help: "Every further ID the member recruited directly pays. IDs recruited by someone else pay nothing." },
    { key: "mode", label: "Spill pays", kind: "select", group: "core", def: "fixed", options: [{ value: "fixed", label: "Fixed ₹ per spill ID" }, { value: "percent", label: "% of the new ID's volume" }] },
    { key: "fixed", label: "₹ per spill ID", kind: "money", group: "core", min: 0, step: 10, def: 100, showIf: { key: "mode", in: ["fixed"] }, help: "A pack can override this (or switch spill off with 0) in its own payouts." },
    { key: "pct", label: "% of the new ID's volume", kind: "percent", group: "core", min: 0, max: 30, step: 0.5, def: 4, showIf: { key: "mode", in: ["percent"] } },
    { key: "depth", label: "Placement levels that earn", kind: "number", group: "core", min: 1, max: 99, def: 99, showIf: { key: "spillKind", in: ["placed_by_others"] }, help: "99 = everyone above the new ID who did not recruit it. 1 = only the member it is placed directly under." },
    { key: "startLeft", label: "Starts after this many members on the left", kind: "number", group: "qual", min: 0, max: 20, def: 1, showIf: { key: "spillKind", in: ["placed_by_others"] } },
    { key: "startRight", label: "…and this many on the right", kind: "number", group: "qual", min: 0, max: 20, def: 1, showIf: { key: "spillKind", in: ["placed_by_others"] }, help: "Every spill ID after the start rule is met pays." },
    ACTIVE,
    ...CAPS,
  ],
  retail: [
    { key: "pct", label: "% margin on customer purchases", kind: "percent", group: "core", min: 0, max: 60, step: 0.5, def: 15, help: "Paid to the seller (sponsor) on product purchases by the people they brought." },
    { key: "includeRenewals", label: "Also on subscription renewals", kind: "bool", group: "core", def: false },
    ACTIVE,
    ...CAPS,
  ],
  slab: [
    { key: "basis", label: "Turnover counted", kind: "select", group: "core", def: "group", options: [{ value: "group", label: "Group turnover (self + team)" }, { value: "personal", label: "Personal turnover" }] },
    { key: "tiers", label: "Number of slabs", kind: "number", group: "core", min: 1, max: 8, def: 3 },
    { key: "thresholds", label: "Turnover needed for each slab (PV)", kind: "list", group: "core", lenKey: "tiers", min: 0, step: 1000, def: [10000, 50000, 200000] },
    { key: "pcts", label: "% paid at each slab (on all turnover)", kind: "list", group: "core", lenKey: "tiers", min: 0, max: 30, step: 0.5, def: [1, 2, 3] },
    ACTIVE,
    ...CAPS.slice(2),
  ],
  extra: [
    { key: "name", label: "Bonus name", kind: "text", group: "core", def: "My bonus" },
    { key: "trigger", label: "Pays when", kind: "select", group: "core", def: "first_order", options: [{ value: "first_order", label: "A new member's first order" }, { value: "repurchase", label: "A repeat order" }, { value: "any_order", label: "Any order" }, { value: "milestone", label: "A member's total volume reaches a milestone" }] },
    { key: "to", label: "Paid to", kind: "select", group: "core", def: "sponsor", options: [{ value: "sponsor", label: "The sponsor (recruiter)" }, { value: "buyer", label: "The member who ordered" }, { value: "parent", label: "The placement parent" }] },
    { key: "mode", label: "Payout type", kind: "select", group: "core", def: "percent", options: [{ value: "percent", label: "% of order volume" }, { value: "fixed", label: "Fixed ₹" }] },
    { key: "value", label: "Value (% or ₹)", kind: "number", group: "core", min: 0, step: 0.5, def: 2 },
    { key: "minOrderPV", label: "Condition: order PV at least", kind: "number", group: "qual", min: 0, step: 100, def: 0 },
    { key: "milestonePV", label: "Milestone total PV", kind: "number", group: "qual", min: 0, step: 500, def: 10000, help: "Only for the milestone trigger." },
    ACTIVE,
    { key: "capTotal", label: "Lifetime cap per member (₹)", kind: "money", group: "caps", min: 0, step: 500, def: 0 },
    ...CAPS.slice(0, 2),
  ],
});

export const TYPE_LABEL = REG_LABEL;
Object.assign(TYPE_LABEL, {
  binary: "Binary", trinary: "Trinary", unilevel: "Unilevel", repurchase: "Repurchase levels", matrix: "Forced matrix", direct: "Direct / fast-start bonus",
  matching: "Matching bonus", stairstep: "Stair-step ranks", generation: "Generation bonus", passup: "Pass-up (x-up)", monoline: "Single line", board: "Board / revolving",
  pool: "Global / leadership pool", rank_cap: "Rank-based income cap", extra: "Custom bonus", spill: "Spill income", retail: "Retail margin", slab: "Turnover slabs",
});

export const defaultParams = (type: ComponentType): Record<string, ParamValue> => {
  const o: Record<string, ParamValue> = {};
  for (const d of PARAM_DEFS[type] ?? []) o[d.key] = Array.isArray(d.def) ? [...d.def] : d.def;
  return o;
};

/** A component's params with defaults filled in and list lengths matched to their level counts. */
export function resolved(c: Component): Record<string, ParamValue> {
  const out = { ...defaultParams(c.type), ...c.params };
  for (const d of PARAM_DEFS[c.type] ?? []) {
    if (d.kind !== "list" || !d.lenKey) continue;
    const n = Math.max(1, Math.round(Number(out[d.lenKey]) || 1));
    const cur = Array.isArray(out[d.key]) ? (out[d.key] as number[]) : [];
    const fill = cur.length ? cur[cur.length - 1]! : 0;
    out[d.key] = Array.from({ length: n }, (_, i) => (typeof cur[i] === "number" ? cur[i]! : d.key === "unlock" ? 0 : d.key === "thresholds" ? Math.max(0, fill) * 2 || 1000 : Math.max(0, fill)));
  }
  return out;
}

// Every earning component can carry a gate.
for (const t of ["direct", "spill", "unilevel", "repurchase", "matrix", "retail", "extra", "generation", "passup", "monoline", "matching", "slab", "stairstep"]) PARAM_DEFS[t] = [...(PARAM_DEFS[t] ?? []), ...GATE];
