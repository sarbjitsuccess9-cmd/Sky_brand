// The plan engine: pure functions over a tree + volumes. The SAME code runs the live payout (persist.ts), the cycle close
// (scripts/mlmbiz-cycle.mjs) and the builder's simulator. Components are PLUGINS (see plugins/): this file owns the tree, the
// event loop, the cycle close, ranks and the simulator. Imports only ./params, ./core, ./messages, ./plugins and types.
import { resolved } from "./params";
import { M, renderMsg } from "./messages/en";
import { credit, isLegComponent, legMinOf, lst, newMState, num, r2, rankFor, releaseHeld, structureOf, type Ctx } from "./core";
import { checkExpr, compileExpr, evalExpr, exprNumber } from "./expr";
import { makeGet } from "./exprContext";
import { getPlugin } from "./plugins/registry";
import "./plugins/index";
import type { Event, Msg, Payout, Plan, SimNode, State, TNode, Side } from "./types";

export { r2, rankFor, legMinOf, structureOf, matrixWidth, isLegComponent, newMState, legCaps } from "./core";
export type { Structure } from "./core";

export type Tree = ReturnType<typeof buildTree>;

/** Builds the working tree and derives group PV, direct counts per leg, activity and rank for every member. */
export function buildTree(plan: Plan, raw: SimNode[]) {
  const byId = new Map<number, TNode>();
  const pre = raw.some((n) => n.gpv !== undefined); // stored stats (live runtime) instead of deriving from the node list
  let ji = 0;
  for (const n of [...raw].sort((a, b) => a.seq - b.seq || a.id - b.id)) {
    const repv = n.repv ?? 0;
    byId.set(n.id, { ...n, repv, pvCycle: num(n.pv) + num(repv), gpv: n.gpv ?? 0, directs: n.directs ?? 0, legDirects: n.legDirects ? { ...n.legDirects } : { L: 0, M: 0, R: 0 }, active: false, rankNo: 0, joinIndex: n.noPay ? 0 : pre ? n.seq : ++ji });
  }
  const sponsorKids = new Map<number, TNode[]>();
  for (const n of byId.values()) {
    if (!pre) {
      let cur: TNode | undefined = n;
      for (let g = 0; cur && g < 5000; g++) {
        cur.gpv += n.pvCycle;
        cur = cur.sponsorId != null ? byId.get(cur.sponsorId) : undefined;
      }
    }
    const sp = n.sponsorId != null ? byId.get(n.sponsorId) : undefined;
    if (!sp) continue;
    sponsorKids.set(sp.id, [...(sponsorKids.get(sp.id) ?? []), n]);
    if (pre) continue;
    sp.directs++;
    let child: TNode | undefined = n;
    for (let g = 0; child && child.parentId != null && child.parentId !== sp.id && g < 5000; g++) child = byId.get(child.parentId);
    if (child && child.parentId === sp.id && child.side) sp.legDirects[child.side]++;
  }
  const { ranks, rules } = plan;
  for (const n of byId.values()) {
    n.active = n.noPay || rules.activePV <= 0 || n.pvCycle >= rules.activePV;
    n.rankNo = Math.max(n.rank ?? 0, rankFor(ranks, { gpv: n.gpv, directs: n.directs, pv: n.pvCycle, cycles: n.cycles, legMin: legMinOf(plan, n), activeMonths: n.activeMonths }));
  }
  const kids = new Map<number, TNode[]>();
  for (const n of byId.values()) if (n.parentId != null) kids.set(n.parentId, [...(kids.get(n.parentId) ?? []), n]);
  const paying = [...byId.values()].filter((n) => !n.noPay).sort((a, b) => a.joinIndex - b.joinIndex);
  return {
    get: (id: number) => byId.get(id),
    all: () => [...byId.values()],
    paying,
    sponsorKids: (id: number) => sponsorKids.get(id) ?? [],
    sponsorUp(id: number): TNode[] {
      const out: TNode[] = [];
      let cur = byId.get(id);
      for (let g = 0; cur && cur.sponsorId != null && g < 5000; g++) {
        cur = byId.get(cur.sponsorId);
        if (cur) out.push(cur);
      }
      return out;
    },
    placementUp(id: number): { node: TNode; depth: number; leg: Side | null }[] {
      const out: { node: TNode; depth: number; leg: Side | null }[] = [];
      let child = byId.get(id);
      for (let d = 1; child && child.parentId != null && d < 5000; d++) {
        const p = byId.get(child.parentId);
        if (!p) break;
        out.push({ node: p, depth: d, leg: child.side });
        child = p;
      }
      return out;
    },
    /** Placement descendants of `id` on each leg that joined before `seq` (spill start rule). */
    legCountBefore(id: number, seq: number): Record<Side, number> {
      const out: Record<Side, number> = { L: 0, M: 0, R: 0 };
      for (const top of kids.get(id) ?? []) {
        if (!top.side) continue;
        const stack = [top];
        while (stack.length) {
          const x = stack.pop()!;
          if (x.seq < seq) out[top.side]++;
          stack.push(...(kids.get(x.id) ?? []));
        }
      }
      return out;
    },
    countWithin(id: number, depth: number): number {
      let level = [id];
      let n = 0;
      for (let d = 0; d < depth && level.length; d++) {
        level = level.flatMap((x) => (kids.get(x) ?? []).map((k) => k.id));
        n += level.length;
      }
      return n;
    },
  };
}


const legsFirst = (plan: Plan) => [...plan.components].sort((a, b) => (getPlugin(a.type)?.phase ?? 1) - (getPlugin(b.type)?.phase ?? 1));

/** Runs the whole plan for ONE paid order (or joining order). Mutates `state`, returns the money to credit. */
/** What the plan counts as leg volume for one event (plan.volume.basis: pv | price | binaryValue | expr). */
export function legValueOf(plan: Plan, tree: Tree, state: State, ev: Event, buyer: TNode): number {
  const v = plan.volume;
  if (v?.basis === "count") return ev.first ? 1 : 0; // every new member is one, whatever they buy
  if (!v || v.basis === "pv") return ev.pv;
  if (v.basis === "price") return ev.amount ?? ev.pv;
  const bv = ev.bv ?? (ev.offerId ? plan.offers?.find((o) => o.id === ev.offerId)?.binaryValue : undefined) ?? 0;
  if (v.basis === "binaryValue") return bv;
  if (v.expr && !checkExpr(v.expr)) return exprNumber(evalExpr(compileExpr(v.expr), makeGet({ plan, tree, state, ev: { ...ev, bv } }, { buyer })));
  return ev.pv;
}

export function evaluateEvent(plan: Plan, tree: Tree, state: State, ev0: Event): Payout[] {
  const buyer = tree.get(ev0.memberId);
  const ev: Event = buyer ? { ...ev0, bv: ev0.bv ?? (ev0.offerId ? plan.offers?.find((o) => o.id === ev0.offerId)?.binaryValue : undefined), legValue: ev0.legValue ?? legValueOf(plan, tree, state, ev0, buyer) } : ev0;
  const c: Ctx = { plan, tree, state, ev, out: [], rankCaps: plan.components.some((x) => x.type === "rank_cap") };
  if (!buyer || !(ev.pv > 0) || buyer.activated === false) return [];
  // Leg plugins first: they open qualification gates ("a pair has been made") for the income plugins that follow.
  for (const comp of legsFirst(plan)) getPlugin(comp.type)?.evaluate?.(c, comp, resolved(comp), buyer);
  const base = c.out.slice();
  for (const comp of plan.components) getPlugin(comp.type)?.after?.(c, comp, resolved(comp), base);
  releaseHeld(c); // earnings kept behind a gate are paid the moment it opens
  if (!state[buyer.id]) newMState();
  const s = (state[buyer.id] ??= newMState());
  s.pvTotal = r2(s.pvTotal + ev.pv);
  return c.out;
}

/** End of cycle: pools / slabs (plugins), rank rewards, flushes carried volume as the plan says. */
export function closeCycle(plan: Plan, tree: Tree, state: State, o: { cycleKey: string; totalPV: number }) {
  const ev: Event = { id: `cyc:${o.cycleKey}`, memberId: 0, pv: 0, first: false };
  const c: Ctx = { plan, tree, state, ev, out: [], rankCaps: false };
  for (const comp of plan.components) getPlugin(comp.type)?.closeCycle?.(c, comp, resolved(comp), { totalPV: o.totalPV });
  const ups = rankUps(plan, tree, state);
  c.out.push(...rankRewards(plan, ups));
  for (const u of ups) { const n = tree.get(u.memberId); if (n) n.rankNo = u.to; }
  releaseHeld(c);
  const flushed: { memberId: number; L: number; M: number; R: number }[] = [];
  const leg = plan.components.find((x) => isLegComponent(x.type));
  if (leg) {
    const p = resolved(leg);
    const mode = String(p.carry);
    for (const [idStr, s] of Object.entries(state)) {
      const lose = { L: 0, M: 0, R: 0 };
      for (const k of ["L", "M", "R"] as const) {
        if (mode === "none") lose[k] = s[k];
        else if (mode === "limited") lose[k] = Math.max(0, s[k] - num(p.carryMax));
        s[k] = r2(s[k] - lose[k]);
        if (p.mode === "count") s[`t${k}` as "tL" | "tM" | "tR"] = r2(s[`t${k}` as "tL" | "tM" | "tR"] - lose[k]); // member-count legs work from totals, so flushed members leave the totals too
      }
      const t = r2(lose.L + lose.M + lose.R);
      if (t > 0) {
        s.flushed = r2(s.flushed + t);
        flushed.push({ memberId: Number(idStr), ...lose });
      }
    }
  }
  return { payouts: c.out, flushed, rankUps: ups };
}

export type RankUp = { memberId: number; from: number; to: number };
/** Members whose current stats (and matched cycles) reach a higher rank than the one they hold. Pure. */
export function rankUps(plan: Plan, tree: Tree, state: State, ids?: number[]): RankUp[] {
  const out: RankUp[] = [];
  for (const n of ids ? ids.map((i) => tree.get(i)) : tree.all()) {
    if (!n || n.noPay) continue;
    const to = rankFor(plan.ranks, { gpv: n.gpv, directs: n.directs, pv: n.pvCycle, cycles: state[n.id]?.cycles ?? n.cycles, legMin: legMinOf(plan, n), activeMonths: n.activeMonths });
    if (to > n.rankNo) out.push({ memberId: n.id, from: n.rankNo, to });
  }
  return out;
}
/** One-time cash reward for every rank step gained (idempotent key per member + rank). */
export function rankRewards(plan: Plan, ups: RankUp[]): Payout[] {
  const out: Payout[] = [];
  for (const u of ups)
    for (let r = u.from + 1; r <= u.to; r++) {
      const k = plan.ranks[r - 1];
      if (k && num(k.rewardCash) > 0) {
        const noteMsg = M("note.rank_reward", { rank: k.name });
        out.push({ memberId: u.memberId, component: "rank", kind: "rank_reward", amount: num(k.rewardCash), key: `rank:${u.memberId}:${r}`, note: renderMsg(noteMsg), noteMsg });
      }
    }
  return out;
}

/** Problems with a plan, as translatable messages (empty = fine). */
export function validatePlanMsgs(plan: Plan): Msg[] {
  const errs: Msg[] = [];
  if (!plan.components.length) errs.push(M("val.empty"));
  if (plan.components.some((c) => c.type === "spill" && resolved(c).spillKind !== "own_directs_after") && !plan.components.some((c) => isLegComponent(c.type) || c.type === "matrix")) errs.push(M("val.spill_structure"));
  if (plan.components.filter((c) => isLegComponent(c.type)).length > 1) errs.push(M("val.leg_both"));
  for (const c of plan.components) {
    const p = resolved(c);
    for (const k of ["pct", "fixed", "overridePct", "infinityPct"]) if (num(p[k]) < 0) errs.push(M("val.negative", { type: c.type, key: k }));
    for (const k of ["pcts", "unlock", "values"]) if (lst(p, k).some((x) => x < 0)) errs.push(M("val.negative_pcts", { type: c.type }));
    if (resolved(c).requires === "pair_made" && !plan.components.some((x) => x.type === "binary" || x.type === "trinary")) errs.push(M("val.gate_needs_legs", { type: c.type }));
  }
  return errs;
}
export const validatePlan = (plan: Plan): string[] => validatePlanMsgs(plan).map((m) => renderMsg(m));

export type SimMember = {
  id: number; name?: string; total: number; byComp: Record<string, number>;
  L: number; M: number; R: number; tL: number; tM: number; tR: number; matched: number; flushed: number;
  gpv: number; rankNo: number; active: boolean; directs: number; pvCycle: number; cycles: number;
  held: number; // earnings still waiting behind a qualification gate
};
export type SimResult = { members: Record<number, SimMember>; payouts: Payout[]; sales: number; totalPaid: number; pct: number; flushedPV: number; warnings: string[]; warningMsgs: Msg[] };

/** Plays a whole cycle for a sample tree: every member's joining order (then repeat order) in join order, then the cycle close. */
export function simulate(plan: Plan, nodes: SimNode[]): SimResult {
  const tree = buildTree(plan, nodes);
  const state: State = {};
  const payouts: Payout[] = [];
  for (const n of tree.all().sort((a, b) => a.seq - b.seq)) {
    if (n.pv > 0) payouts.push(...evaluateEvent(plan, tree, state, { id: `j${n.id}`, memberId: n.id, pv: n.pv, amount: plan.offers?.find((o) => o.id === n.offerId)?.price ?? n.pv, first: true, kind: "join", offerId: n.offerId }));
    if ((n.repv ?? 0) > 0) payouts.push(...evaluateEvent(plan, tree, state, { id: `r${n.id}`, memberId: n.id, pv: n.repv ?? 0, first: false, kind: "product", offerId: n.offerId }));
  }
  const sales = tree.all().reduce((t, n) => t + n.pvCycle, 0);
  const ups = rankUps(plan, tree, state);
  payouts.push(...rankRewards(plan, ups));
  for (const u of ups) { const n = tree.get(u.memberId); if (n) n.rankNo = u.to; }
  const cc = closeCycle(plan, tree, state, { cycleKey: "sim", totalPV: sales });
  payouts.push(...cc.payouts);
  const members: Record<number, SimMember> = {};
  for (const n of tree.all()) {
    const s = state[n.id] ?? newMState();
    members[n.id] = { id: n.id, name: n.name, total: 0, byComp: {}, L: s.L, M: s.M, R: s.R, tL: s.tL, tM: s.tM, tR: s.tR, matched: s.matched, flushed: s.flushed, gpv: n.gpv, rankNo: n.rankNo, active: n.active, directs: n.directs, pvCycle: n.pvCycle, cycles: s.cycles, held: r2((s.held ?? []).reduce((t, h) => t + h.amount, 0)) };
  }
  for (const p of payouts) {
    const m = members[p.memberId];
    if (!m) continue;
    m.total = r2(m.total + p.amount);
    m.byComp[p.component] = r2((m.byComp[p.component] ?? 0) + p.amount);
  }
  const totalPaid = r2(payouts.reduce((t, p) => t + p.amount, 0));
  const pct = sales > 0 ? r2((totalPaid / sales) * 100) : 0;
  const warningMsgs: Msg[] = [];
  if (pct > 75) warningMsgs.push(M("warn.payout_extreme", { pct }));
  else if (pct > 60) warningMsgs.push(M("warn.payout_high", { pct }));
  return { members, payouts, sales, totalPaid, pct, flushedPV: r2(Object.values(members).reduce((t, m) => t + m.flushed, 0)), warnings: warningMsgs.map((m) => renderMsg(m)), warningMsgs };
}
