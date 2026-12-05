// Shared building blocks for the evaluator and every component plugin: money helpers, caps, the qualification gate (with held
// earnings), and credit(). No imports from evaluate.ts at runtime (types only) so plugins can import this without cycles.
import { resolved } from "./params";
import { M, renderMsg } from "./messages/en";
import type { Tree } from "./evaluate";
import type { Component, CustomRule, Event, GateSpec, MState, Msg, Payout, Plan, Rank, Side, State, TNode } from "./types";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
export type P = Record<string, number | boolean | string | number[]>;
export const lst = (p: P, k: string): number[] => (Array.isArray(p[k]) ? (p[k] as number[]) : []);

export function rankFor(ranks: Rank[], s: { gpv: number; directs: number; pv: number; cycles?: number; legMin?: number; activeMonths?: number }): number {
  let r = 0;
  ranks.forEach((k, i) => {
    if (
      s.gpv >= k.minGroupPV && s.directs >= k.minDirects && s.pv >= k.minPersonalPV &&
      (s.cycles ?? 0) >= num(k.minCycles) && (s.legMin ?? 0) >= num(k.minLegDirects) && (s.activeMonths ?? 0) >= num(k.minActiveMonths)
    ) r = i + 1;
  });
  return r;
}

export type Structure = "binary" | "trinary" | "matrix" | "line" | "tree";
/** How members are placed: decides slots in the simulator and the placement rule when someone joins. */
export function structureOf(plan: Plan): Structure {
  const L = plan.structure?.legs;
  if (L === "none") return plan.components.some((x) => x.type === "matrix") ? "matrix" : "tree";
  if (L === 1) return "line";
  if (L === 2 && !plan.components.some((x) => x.type === "matrix")) return "binary";
  if (L === 3) return "trinary";
  const t = plan.components.map((x) => x.type);
  if (t.includes("binary")) return "binary";
  if (t.includes("trinary")) return "trinary";
  if (t.includes("matrix")) return "matrix";
  if (t.includes("monoline")) return "line";
  return "tree";
}
export const matrixWidth = (plan: Plan) => {
  const m = plan.components.find((x) => x.type === "matrix");
  return m ? Math.max(2, num(resolved(m).width)) : 3;
};
export const isLegComponent = (t: string) => t === "binary" || t === "trinary";

/** Leg capacity per slot (L, M, R order): 1 unless the plan says otherwise; Infinity = unlimited. */
export const legCaps = (plan: Plan): number[] => (plan.structure?.legWidth ?? []).map((w) => (w === "unlimited" ? Infinity : Math.max(1, num(w))));

/** Directs on the weakest leg (binary / trinary) — or all directs when the plan has no legs. */
export function legMinOf(plan: Plan, n: { directs: number; legDirects: Record<Side, number> }): number {
  const st = structureOf(plan);
  return st === "binary" ? Math.min(n.legDirects.L, n.legDirects.R) : st === "trinary" ? Math.min(n.legDirects.L, n.legDirects.M, n.legDirects.R) : n.directs;
}

export const newMState = (): MState => ({ L: 0, M: 0, R: 0, tL: 0, tM: 0, tR: 0, opened: false, matched: 0, flushed: 0, cycles: 0, used: {}, day: 0, week: 0, pvTotal: 0, reentries: 0 });

export type Ctx = { plan: Plan; tree: Tree; state: State; ev: Event; out: Payout[]; rankCaps: boolean };
export const st = (c: Ctx, id: number): MState => (c.state[id] ??= newMState());
const usedOf = (s: MState, comp: string) => (s.used[comp] ??= { day: 0, week: 0, cycle: 0, total: 0 });
export const nm = (c: Ctx, id: number) => c.tree.get(id)?.name ?? `#${id}`;
export const offerById = (c: Ctx, id: string | undefined) => (id ? c.plan.offers?.find((o) => o.id === id) : undefined);
/** A pair has been made: the opening pair (or any matched pair / cycle) is complete. */
export const pairMade = (s: MState | undefined) => !!s && (s.cycles > 0 || s.matched > 0);

/** The qualification gate declared by a component's params (requires / gateDirects / gateRank / gateHold). */
export const gateOf = (p: P): GateSpec => ({ requires: (["none", "pair_made", "legs_directs", "rank"].includes(String(p.requires)) ? String(p.requires) : "none") as GateSpec["requires"], directs: num(p.gateDirects), rank: num(p.gateRank), hold: p.gateHold !== false });
export function gateOK(c: Ctx, n: TNode, g: GateSpec): boolean {
  switch (g.requires) {
    case "pair_made": return pairMade(c.state[n.id]);
    case "legs_directs": return legMinOf(c.plan, n) >= g.directs;
    case "rank": return n.rankNo >= g.rank;
    default: return true;
  }
}

/** How much more this member may still earn from this component (component caps, plan-wide caps and the rank cap). */
export function room(c: Ctx, comp: Component, id: number): number {
  const p = resolved(comp);
  const s = st(c, id);
  const u = usedOf(s, comp.id);
  let r = Infinity;
  const me = c.tree.get(id);
  const lift = me && me.rankNo > 0 ? num(c.plan.ranks[me.rankNo - 1]?.capLift) : 0;
  const lim = (cap: unknown, used: number, add = 0) => {
    const v = num(cap);
    if (v > 0) r = Math.min(r, v + add - used);
  };
  lim(p.capDaily, u.day, lift);
  lim(p.capWeekly, u.week, lift);
  lim(c.plan.rules.capDailyAll, s.day, lift);
  lim(c.plan.rules.capWeeklyAll, s.week, lift);
  lim(p.capCycle, u.cycle);
  lim(p.capTotal, u.total);
  if (c.rankCaps) {
    const cap = me && me.rankNo > 0 ? c.plan.ranks[me.rankNo - 1]?.capDaily : 0;
    if (cap && cap > 0) r = Math.min(r, cap - s.day);
  }
  return Math.max(0, r);
}

export type CreditOpts = { volume?: number; sourceId?: number; msg: Msg; sub?: string; gate?: GateSpec; released?: boolean; keyOverride?: string };

/**
 * Pays one amount. Order of checks: brand/root never paid → not activated / autoship → qualification gate (held or skipped) →
 * rank boost → caps. Returns what was actually paid.
 */
export function credit(c: Ctx, comp: Component, memberId: number, amount: number, o: CreditOpts): number {
  const n = c.tree.get(memberId);
  amount = r2(amount);
  if (!n || n.noPay || amount <= 0 || n.activated === false) return 0;
  if (c.plan.rules.requireAutoship && !n.autoship) return 0;
  const key = o.keyOverride ?? `${c.ev.id}:${comp.id}:${memberId}${o.sub ? `:${o.sub}` : ""}`;
  const gate = o.gate ?? gateOf(resolved(comp));
  if (!gateOK(c, n, gate)) {
    if (gate.hold) (st(c, memberId).held ??= []).push({ comp: comp.id, amount, volume: o.volume, sourceId: o.sourceId, key, note: o.msg, gate });
    return 0;
  }
  const boost = n.rankNo > 0 ? num(c.plan.ranks[n.rankNo - 1]?.boostPct) : 0;
  if (boost > 0) amount = r2(amount * (1 + boost / 100));
  const paid = r2(Math.min(amount, room(c, comp, memberId)));
  if (paid <= 0) return 0;
  const s = st(c, memberId);
  const u = usedOf(s, comp.id);
  u.day += paid; u.week += paid; u.cycle += paid; u.total += paid;
  s.day += paid; s.week += paid;
  const capped = paid < amount;
  c.out.push({
    memberId, component: comp.id, kind: comp.type, amount: paid, volume: o.volume, sourceId: o.sourceId, key,
    note: renderMsg(o.msg) + (capped ? " (capped)" : "") + (o.released ? " (released)" : ""), noteMsg: o.msg, capped, released: o.released,
  });
  return paid;
}

/** The synthetic component a custom rule is paid under: its id is the rule id (caps and held pots are tracked per rule). */
export const ruleComp = (r: CustomRule): Component => ({ id: r.id, type: "custom_rules", params: { capDaily: r.caps?.daily ?? 0, capWeekly: r.caps?.weekly ?? 0, capCycle: r.caps?.cycle ?? 0, capTotal: r.caps?.total ?? 0 } });

/** Pays everything held back by a gate that is now open (called at the end of every event / cycle close). */
export function releaseHeld(c: Ctx) {
  for (const [idStr, s] of Object.entries(c.state)) {
    if (!s.held?.length) continue;
    const n = c.tree.get(Number(idStr));
    if (!n) continue;
    const keep: typeof s.held = [];
    for (const h of s.held) {
      const comp = c.plan.components.find((x) => x.id === h.comp) ?? (() => { const r = c.plan.payoutRules?.find((x) => x.id === h.comp); return r ? ruleComp(r) : undefined; })();
      if (!comp || !gateOK(c, n, h.gate)) { keep.push(h); continue; }
      credit(c, comp, n.id, h.amount, { volume: h.volume, sourceId: h.sourceId, msg: h.note, gate: { ...h.gate, requires: "none" }, released: true, keyOverride: `${h.key}:rel` });
    }
    s.held = keep;
  }
}

export { M };
