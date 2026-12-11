// Plan model shared by the builder, the simulator and the live payout run. Types only (erased at runtime).
export type Side = "L" | "M" | "R";
export type ParamValue = number | boolean | string | number[];
export type ComponentType =
  | "binary" | "trinary" | "unilevel" | "repurchase" | "matrix" | "direct" | "matching" | "stairstep"
  | "generation" | "passup" | "monoline" | "board" | "pool" | "rank_cap" | "extra"
  | "spill" | "retail" | "slab" | "upline_levels" | "custom_rules";
/** Qualification gate usable on any earning component: the member earns only once it is met (earnings can be held and released). */
export type GateSpec = { requires: "none" | "pair_made" | "legs_directs" | "rank"; directs: number; rank: number; hold: boolean };
export type HeldItem = { comp: string; amount: number; volume?: number; sourceId?: number; key: string; note: Msg; gate: GateSpec };

/** Translatable text: a dictionary key + params (params may themselves be Msgs). English defaults live in messages/en.ts. */
export type Msg = { k: string; p?: Record<string, string | number | Msg> };

export type Component = { id: string; type: ComponentType; params: Record<string, ParamValue> };

/** Rank 0 is "Member"; plan.ranks[0] is rank 1. Conditions are ANDed; omitted/0 = not required. */
export type Rank = {
  name: string;
  minGroupPV: number; // group PV (self + whole sponsor downline) in the cycle
  minDirects: number;
  minPersonalPV: number;
  pct: number; // stair-step % of group volume
  poolShares: number; // shares in the global / leadership pool
  capDaily: number; // daily income cap for this rank (used by rank_cap), 0 = none
  minCycles?: number; // matched binary cycles (lifetime) — e.g. 3 → Silver, 6 → Gold, 12 → …
  minLegDirects?: number; // directs needed on EACH leg
  minActiveMonths?: number; // cycles in which the member was active
  rewardCash?: number; // one-time ₹ bonus when the rank is first reached
  boostPct?: number; // % boost on every bonus the member earns while holding the rank
  capLift?: number; // ₹ added to every daily/weekly cap while holding the rank
};

/** Payout settings applied when money reaches the wallet / is withdrawn. */
export type PayoutRules = { adminChargePct: number; tdsPct: number; minWithdrawal: number; payoutDay: number /* 0 = any day, 1-28 = day of month */ };

export type Rules = {
  spillEligible: boolean; // income from members placed under you by someone else's recruiting
  activePV: number; // personal PV per cycle that makes a member "active" (0 = everyone is active)
  placement: "auto" | "manual"; // auto = system places; manual = sponsor drags waiting members into the tree
  placeBy?: "extreme" | "breadth"; // auto placement: "extreme" = straight down the chosen side (left of left of left…) until a slot is free; "breadth" = shallowest free slot inside that side. Default: extreme
  cycle: "daily" | "weekly" | "monthly";
  repurchaseCounts: boolean; // repeat orders / renewals count as binary volume
  minJoinAmount?: number; // first order below this does not make the member eligible (0 = any)
  capDailyAll?: number; // plan-wide ₹ cap on everything one member earns per day (0 = none)
  capWeeklyAll?: number; // …per week
  requireAutoship?: boolean; // earners need a running subscription (autoship) to be paid
  payout?: PayoutRules;
};

/** Per-offer payout overrides. Pair / spill / levels / repurchase belong to the EARNER's pack; directBonus to the pack that was BOUGHT. */
export type OfferPayouts = {
  pairPayout?: number; // ₹ per binary cycle / pair
  spillPayout?: number; // ₹ per spill ID (0 = this pack earns no spill)
  directBonus?: number; // ₹ to the sponsor when this pack is bought
  repurchasePct?: number; // % the sponsor earns on this member's repeat purchases (retail component)
  levelPcts?: number[]; // replaces the % list of unilevel / repurchase levels for earners holding this pack
};
export type OfferKind = "joining_pack" | "subscription" | "product" | "free_join";
export type Offer = { id: string; kind: OfferKind; name: string; price: number; pv: number; binaryValue?: number; cycle?: "monthly" | "quarterly" | "yearly"; minAmount?: number; payouts: OfferPayouts };

/** What counts as leg volume. */
export type VolumeSpec = { basis: "pv" | "price" | "binaryValue" | "count" | "expr"; expr?: string };
/** Shape of the tree and what members may see of it. */
export type StructureSpec = {
  legs: number | "none"; // 1 = single line, 2 binary, 3 trinary, "none" = nodeless pool
  legWidth?: (number | "unlimited")[]; // capacity of each leg under one member (e.g. ["unlimited", 1])
  maxDepth?: number | "unlimited";
  placement?: "breadth" | "extreme" | "balance" | "manual" | "custom";
  overflow?: "spill" | "reject"; // what happens when the wanted slot is full
  visibility?: { levelsDown: number | "all"; levelsUp: number | "all"; showNames: boolean; showVolumes: boolean };
  display?: { orientation: "down" | "up"; legColors?: string[]; nodeLabel?: string };
};
export type RuleWho =
  | "sponsor" | "self" | "buyer" | "placement_parent"
  | { line: "sponsor" | "placement"; levels?: number | "all" | [number, number]; nth?: number }
  | { leg: "left" | "middle" | "right"; levels?: number | "all" | [number, number] }
  | { rank: number };
export type RuleAmount = { fixed?: number; pct?: number; of?: string; table?: Record<string, number>; levels?: { pct?: number; fixed?: number }[]; repeatLast?: boolean; expr?: string };
/** A payout rule from a SkyPlan file, evaluated by the custom_rules plugin. */
export type CustomRule = {
  id: string; name?: string;
  on: "join" | "order" | "renewal" | "repeat" | "cycle_close" | "rank_up" | "milestone";
  who: RuleWho; amount: RuleAmount;
  if?: string; gate?: Partial<GateSpec>; directOnly?: boolean; products?: string[]; nthDirect?: { atLeast?: number; atMost?: number };
  caps?: { daily?: number; weekly?: number; cycle?: number; total?: number }; once?: boolean; milestone?: number; rank?: number;
};

export type Plan = {
  components: Component[]; ranks: Rank[]; rules: Rules; offers?: Offer[];
  volume?: VolumeSpec; structure?: StructureSpec; payoutRules?: CustomRule[];
  labels?: Record<string, Record<string, string>>; // per-language message overrides { en: { "note.cycles": "…" } }
};

/** One member of a tree. pv = joining order PV, repv = repeat-order PV (both in the same cycle). */
export type SimNode = {
  id: number;
  parentId: number | null; // placement parent
  sponsorId: number | null; // who recruited
  side: Side | null;
  seq: number;
  pv: number;
  repv?: number;
  noPay?: boolean; // the brand/root
  name?: string;
  rank?: number; // rank held coming into the cycle
  ageDays?: number;
  offerId?: string; // the pack the member joined with
  activated?: boolean; // met the minimum joining amount (default true)
  autoship?: boolean; // has a running subscription
  // Stored stats (live runtime). When any node carries `gpv`, buildTree trusts these instead of deriving from the node list.
  gpv?: number;
  directs?: number;
  legDirects?: Record<Side, number>;
  activeMonths?: number;
  cycles?: number; // matched binary cycles (lifetime)
  legCount?: Record<Side, number>; // placement descendants per leg (stored counters)
  directIndex?: number; // 1-based order among the sponsor's directs
  within?: number; // placement descendants within the matrix depth (incl. the new member)
};

export type TNode = SimNode & {
  pvCycle: number;
  gpv: number;
  directs: number;
  legDirects: Record<Side, number>;
  active: boolean;
  rankNo: number;
  joinIndex: number; // 1-based order among paying members
};

export type Used = { day: number; week: number; cycle: number; total: number };
export type MState = {
  L: number; M: number; R: number; // carry (volume waiting to be paired)
  tL: number; tM: number; tR: number; // volume that ever arrived
  opened: boolean;
  matched: number; flushed: number;
  cycles: number; // matched binary cycles / pairs, lifetime (rank input)
  used: Record<string, Used>;
  held?: HeldItem[]; // earnings waiting for a qualification gate
  day: number; week: number; // all earnings today / this week (rank caps)
  pvTotal: number; reentries: number;
};
export type State = Record<number, MState>;

export type EventKind = "join" | "renewal" | "product";
/** amount = price paid, bv = binary value of what was bought (money counted in the legs), legValue = what the plan credits to the legs (filled by evaluateEvent from plan.volume). */
export type Event = { id: string; memberId: number; pv: number; amount?: number; bv?: number; legValue?: number; first: boolean; offerId?: string; kind?: EventKind };

export type Payout = {
  memberId: number;
  component: string;
  kind: ComponentType | "rank_reward";
  amount: number;
  volume?: number;
  sourceId?: number;
  key: string; // idempotency key (unique per programme)
  note: string; // English text (legacy / fallback)
  noteMsg: Msg; // translatable form: render with renderMsg(noteMsg, dict)
  capped?: boolean; // the amount was cut by a cap
  released?: boolean; // paid out of the held pot after a gate opened
};
