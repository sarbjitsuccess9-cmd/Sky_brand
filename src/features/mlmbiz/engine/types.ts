// Plan model shared by the builder, the simulator and the live payout run. Types only (erased at runtime).
export type Side = "L" | "M" | "R";
export type ParamValue = number | boolean | string | number[];
export type ComponentType =
  | "binary" | "trinary" | "unilevel" | "repurchase" | "matrix" | "direct" | "matching" | "stairstep"
  | "generation" | "passup" | "monoline" | "board" | "pool" | "rank_cap" | "extra";

export type Component = { id: string; type: ComponentType; params: Record<string, ParamValue> };

/** Rank 0 is "Member"; plan.ranks[0] is rank 1. */
export type Rank = {
  name: string;
  minGroupPV: number; // group PV (self + whole sponsor downline) in the cycle
  minDirects: number;
  minPersonalPV: number;
  pct: number; // stair-step % of group volume
  poolShares: number; // shares in the global pool
  capDaily: number; // daily income cap for this rank (used by rank_cap), 0 = none
};

export type Rules = {
  spillEligible: boolean; // income from members placed under you by someone else's recruiting
  activePV: number; // personal PV per cycle that makes a member "active"
  placement: "auto" | "manual"; // auto = system places; manual = sponsor drags waiting members into the tree
  cycle: "daily" | "weekly" | "monthly";
  repurchaseCounts: boolean; // repeat orders count as binary volume
};

export type Plan = { components: Component[]; ranks: Rank[]; rules: Rules };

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
  used: Record<string, Used>;
  day: number; week: number; // all earnings today / this week (rank caps)
  pvTotal: number; reentries: number;
};
export type State = Record<number, MState>;

export type Event = { id: string; memberId: number; pv: number; amount?: number; first: boolean };

export type Payout = {
  memberId: number;
  component: string;
  kind: ComponentType;
  amount: number;
  volume?: number;
  sourceId?: number;
  key: string; // idempotency key (unique per programme)
  note: string;
};
