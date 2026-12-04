// The plan engine: pure functions over a tree + volumes. The SAME code runs the live payout (persist.ts), the cycle close
// (scripts/mlmbiz-cycle.mjs) and the builder's simulator. No imports except ./params and ./types (so Node can run it as is).
import { resolved } from "./params";
import type { Component, Event, MState, Payout, Plan, Rank, Side, SimNode, State, TNode } from "./types";

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
type P = Record<string, number | boolean | string | number[]>;
const lst = (p: P, k: string): number[] => (Array.isArray(p[k]) ? (p[k] as number[]) : []);

// ── tree ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function rankFor(ranks: Rank[], s: { gpv: number; directs: number; pv: number }): number {
  let r = 0;
  ranks.forEach((k, i) => {
    if (s.gpv >= k.minGroupPV && s.directs >= k.minDirects && s.pv >= k.minPersonalPV) r = i + 1;
  });
  return r;
}

export type Tree = ReturnType<typeof buildTree>;

/** Builds the working tree and derives group PV, direct counts per leg, activity and rank for every member. */
export function buildTree(plan: Plan, raw: SimNode[]) {
  const byId = new Map<number, TNode>();
  let ji = 0;
  for (const n of [...raw].sort((a, b) => a.seq - b.seq || a.id - b.id)) {
    const repv = n.repv ?? 0;
    byId.set(n.id, { ...n, repv, pvCycle: num(n.pv) + num(repv), gpv: 0, directs: 0, legDirects: { L: 0, M: 0, R: 0 }, active: false, rankNo: 0, joinIndex: n.noPay ? 0 : ++ji });
  }
  const sponsorKids = new Map<number, TNode[]>();
  for (const n of byId.values()) {
    let cur: TNode | undefined = n;
    for (let g = 0; cur && g < 5000; g++) {
      cur.gpv += n.pvCycle;
      cur = cur.sponsorId != null ? byId.get(cur.sponsorId) : undefined;
    }
    const sp = n.sponsorId != null ? byId.get(n.sponsorId) : undefined;
    if (!sp) continue;
    sp.directs++;
    sponsorKids.set(sp.id, [...(sponsorKids.get(sp.id) ?? []), n]);
    let child: TNode | undefined = n;
    for (let g = 0; child && child.parentId != null && child.parentId !== sp.id && g < 5000; g++) child = byId.get(child.parentId);
    if (child && child.parentId === sp.id && child.side) sp.legDirects[child.side]++;
  }
  const { ranks, rules } = plan;
  for (const n of byId.values()) {
    n.active = n.noPay || rules.activePV <= 0 || n.pvCycle >= rules.activePV;
    n.rankNo = Math.max(n.rank ?? 0, rankFor(ranks, { gpv: n.gpv, directs: n.directs, pv: n.pvCycle }));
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

export const newMState = (): MState => ({ L: 0, M: 0, R: 0, tL: 0, tM: 0, tR: 0, opened: false, matched: 0, flushed: 0, used: {}, day: 0, week: 0, pvTotal: 0, reentries: 0 });

type Ctx = { plan: Plan; tree: Tree; state: State; ev: Event; out: Payout[]; rankCaps: boolean };
const st = (c: Ctx, id: number): MState => (c.state[id] ??= newMState());
const usedOf = (s: MState, comp: string) => (s.used[comp] ??= { day: 0, week: 0, cycle: 0, total: 0 });

/** How much more this member may still earn from this component (component caps and the rank cap). */
function room(c: Ctx, comp: Component, id: number): number {
  const p = resolved(comp);
  const s = st(c, id);
  const u = usedOf(s, comp.id);
  let r = Infinity;
  const lim = (cap: unknown, used: number) => {
    const v = num(cap);
    if (v > 0) r = Math.min(r, v - used);
  };
  lim(p.capDaily, u.day);
  lim(p.capWeekly, u.week);
  lim(p.capCycle, u.cycle);
  lim(p.capTotal, u.total);
  if (c.rankCaps) {
    const n = c.tree.get(id);
    const cap = n && n.rankNo > 0 ? c.plan.ranks[n.rankNo - 1]?.capDaily : 0;
    if (cap && cap > 0) r = Math.min(r, cap - s.day);
  }
  return Math.max(0, r);
}

/** Pays one amount, honouring caps. Returns what was actually paid. The brand/root is never paid. */
function credit(c: Ctx, comp: Component, memberId: number, amount: number, o: { volume?: number; sourceId?: number; note: string; sub?: string }): number {
  const n = c.tree.get(memberId);
  amount = r2(amount);
  if (!n || n.noPay || amount <= 0) return 0;
  const paid = r2(Math.min(amount, room(c, comp, memberId)));
  if (paid <= 0) return 0;
  const s = st(c, memberId);
  const u = usedOf(s, comp.id);
  u.day += paid; u.week += paid; u.cycle += paid; u.total += paid;
  s.day += paid; s.week += paid;
  c.out.push({
    memberId, component: comp.id, kind: comp.type, amount: paid, volume: o.volume, sourceId: o.sourceId,
    key: `${c.ev.id}:${comp.id}:${memberId}${o.sub ? `:${o.sub}` : ""}`,
    note: o.note + (paid < amount ? " (capped)" : ""),
  });
  return paid;
}

const nm = (c: Ctx, id: number) => c.tree.get(id)?.name ?? `#${id}`;
const inr = (n: number) => `₹${r2(n).toLocaleString("en-IN")}`;

// ── components ──────────────────────────────────────────────────────────────────────────────────────────────────────
function binary(c: Ctx, comp: Component, p: P, a: TNode) {
  const s = st(c, a.id);
  if (a.legDirects.L < num(p.reqLeft) || a.legDirects.R < num(p.reqRight) || a.pvCycle < num(p.minPV)) return;
  const unit = Math.max(1, num(p.unit ?? p.pairUnit));
  const fixedMode = p.mode === "fixed";
  const pct = num(p.pct);
  const fixed = num(p.fixed);
  if (!s.opened) {
    const [x = 1, y = 1] = String(p.opening ?? "1:1").split(":").map(Number);
    const lo = Math.min(x, y) * unit;
    const hi = Math.max(x, y) * unit;
    if (lo === hi) s.opened = true;
    else {
      if (Math.min(s.L, s.R) < lo || Math.max(s.L, s.R) < hi) return;
      const small: "L" | "R" = s.L <= s.R ? "L" : "R";
      const big: "L" | "R" = small === "L" ? "R" : "L";
      credit(c, comp, a.id, fixedMode ? fixed : (lo * pct) / 100, { volume: lo, note: `Opening pair ${x}:${y} matched (${lo} + ${hi} PV)`, sub: "open" });
      s[small] = r2(s[small] - lo);
      s[big] = r2(s[big] - hi);
      s.opened = true;
      s.matched += lo;
      return;
    }
  }
  let matched = Math.min(s.L, s.R);
  let pairs = 0;
  if (fixedMode) {
    pairs = Math.floor(matched / unit + 1e-9);
    matched = pairs * unit;
  }
  if (matched <= 0) return;
  const gross = fixedMode ? pairs * fixed : (matched * pct) / 100;
  const rm = room(c, comp, a.id);
  let allowed = matched;
  if (gross > rm) {
    const f = gross > 0 ? rm / gross : 0;
    allowed = fixedMode ? Math.floor(pairs * f + 1e-9) * unit : matched * f;
  }
  const amt = fixedMode ? (allowed / unit) * fixed : (allowed * pct) / 100;
  credit(c, comp, a.id, amt, { volume: r2(allowed), note: `Matched ${r2(allowed)} PV${fixedMode ? ` (${allowed / unit} pairs)` : ` at ${pct}%`}`, sub: `m${s.matched}` });
  const consumed = p.capFlush === "flush" ? matched : allowed;
  s.L = r2(s.L - consumed);
  s.R = r2(s.R - consumed);
  s.matched = r2(s.matched + allowed);
  if (consumed > allowed) s.flushed = r2(s.flushed + 2 * (consumed - allowed));
}

function trinary(c: Ctx, comp: Component, p: P, a: TNode) {
  const s = st(c, a.id);
  const need = num(p.reqEach);
  if (a.legDirects.L < need || a.legDirects.M < need || a.legDirects.R < need || a.pvCycle < num(p.minPV)) return;
  const matched = Math.min(s.L, s.M, s.R);
  if (matched <= 0) return;
  const pct = num(p.pct);
  const gross = (matched * pct) / 100;
  const rm = room(c, comp, a.id);
  const allowed = gross > rm ? (gross > 0 ? (matched * rm) / gross : 0) : matched;
  credit(c, comp, a.id, (allowed * pct) / 100, { volume: r2(allowed), note: `Matched ${r2(allowed)} PV across three legs at ${pct}%`, sub: `m${s.matched}` });
  s.L = r2(s.L - allowed); s.M = r2(s.M - allowed); s.R = r2(s.R - allowed);
  s.matched = r2(s.matched + allowed);
}

/** Sponsor-line levels: unilevel and repurchase. Compression skips inactive members; unlock needs N directs per level. */
function levels(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const pcts = lst(p, "pcts");
  const unlock = lst(p, "unlock");
  const nLevels = pcts.length;
  const needActive = p.requireActive !== false;
  const compress = Boolean(p.compress);
  const v = c.ev.pv;
  let lvl = 0;
  let infinityDone = !(num(p.infinityPct) > 0);
  for (const a of c.tree.sponsorUp(buyer.id)) {
    const skip = needActive && !a.active;
    if (compress && skip) continue;
    lvl++;
    if (lvl > nLevels) {
      if (!infinityDone && !skip && a.rankNo >= num(p.infinityRank)) {
        credit(c, comp, a.id, (v * num(p.infinityPct)) / 100, { volume: v, sourceId: buyer.id, note: `Infinity bonus ${num(p.infinityPct)}% on ${nm(c, buyer.id)}`, sub: "inf" });
        infinityDone = true;
      }
      if (infinityDone) break;
      continue;
    }
    if (skip || a.directs < num(unlock[lvl - 1])) continue;
    credit(c, comp, a.id, (v * num(pcts[lvl - 1])) / 100, { volume: v, sourceId: buyer.id, note: `Level ${lvl}: ${num(pcts[lvl - 1])}% of ${v} PV (${nm(c, buyer.id)})` });
  }
}

function matrix(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const width = Math.max(2, num(p.width));
  const depth = Math.max(1, num(p.depth));
  const pcts = lst(p, "pcts");
  const needActive = p.requireActive !== false;
  const slots = Array.from({ length: depth }, (_, i) => width ** (i + 1)).reduce((x, y) => x + y, 0);
  for (const { node: a, depth: d } of c.tree.placementUp(buyer.id)) {
    if (d > depth) break;
    if (!(needActive && !a.active)) credit(c, comp, a.id, (c.ev.pv * num(pcts[d - 1])) / 100, { volume: c.ev.pv, sourceId: buyer.id, note: `Matrix level ${d}: ${num(pcts[d - 1])}% (${nm(c, buyer.id)})` });
    const bonus = num(p.cycleBonus);
    if (c.ev.first && bonus > 0) {
      const count = c.tree.countWithin(a.id, depth);
      if (count > 0 && count % slots === 0) {
        const keep = num(p.reentryPct);
        credit(c, comp, a.id, (bonus * (100 - keep)) / 100, { sourceId: buyer.id, note: `Matrix cycle ${count / slots} completed${keep ? ` (${keep}% kept for re-entry)` : ""}`, sub: `cyc${count}` });
        if (keep > 0) st(c, a.id).reentries++;
      }
    }
  }
}

function direct(c: Ctx, comp: Component, p: P, buyer: TNode) {
  if (p.firstOnly !== false && !c.ev.first) return;
  const s = c.tree.sponsorUp(buyer.id)[0];
  if (!s || (p.requireActive !== false && !s.active)) return;
  let pct = num(p.pct);
  if (num(p.fastDays) > 0 && (s.ageDays ?? 0) <= num(p.fastDays)) pct = Math.max(pct, num(p.fastPct));
  credit(c, comp, s.id, (c.ev.pv * pct) / 100 + (c.ev.first ? num(p.fixed) : 0), { volume: c.ev.pv, sourceId: buyer.id, note: `Direct bonus ${pct}% on ${nm(c, buyer.id)}` });
}

function stairstep(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const ba = num(p.breakawayRank);
  let paid = 0;
  let broke = false;
  let gens = 0;
  for (const a of c.tree.sponsorUp(buyer.id)) {
    const skip = p.requireActive !== false && !a.active;
    if (broke) {
      if (a.rankNo >= ba && !skip && gens < num(p.overrideGens)) {
        gens++;
        credit(c, comp, a.id, (c.ev.pv * num(p.overridePct)) / 100, { volume: c.ev.pv, sourceId: buyer.id, note: `Breakaway override ${num(p.overridePct)}% (${nm(c, buyer.id)})`, sub: "ovr" });
      }
      continue;
    }
    if (skip) continue;
    const r = a.rankNo > 0 ? c.plan.ranks[a.rankNo - 1]?.pct ?? 0 : 0;
    if (r > paid) {
      credit(c, comp, a.id, (c.ev.pv * (r - paid)) / 100, { volume: c.ev.pv, sourceId: buyer.id, note: `${c.plan.ranks[a.rankNo - 1]?.name ?? "Rank"} differential ${r2(r - paid)}% (${nm(c, buyer.id)})` });
      paid = r;
    }
    if (ba > 0 && a.rankNo >= ba) broke = true;
  }
}

function generation(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const pcts = lst(p, "pcts");
  let gen = 0;
  for (const a of c.tree.sponsorUp(buyer.id)) {
    if (a.rankNo < num(p.leaderRank) || (p.requireActive !== false && !a.active)) continue;
    gen++;
    if (gen > pcts.length) break;
    credit(c, comp, a.id, (c.ev.pv * num(pcts[gen - 1])) / 100, { volume: c.ev.pv, sourceId: buyer.id, note: `Generation ${gen}: ${num(pcts[gen - 1])}% (${nm(c, buyer.id)})` });
  }
}

function passup(c: Ctx, comp: Component, p: P, buyer: TNode) {
  if (!c.ev.first) return;
  const [s, s2] = c.tree.sponsorUp(buyer.id);
  if (!s) return;
  const idx = c.tree.sponsorKids(s.id).findIndex((k) => k.id === buyer.id) + 1;
  const to = idx > 0 && idx <= num(p.x) ? s2 : s;
  if (!to || (p.requireActive !== false && !to.active)) return;
  credit(c, comp, to.id, (c.ev.pv * num(p.pct)) / 100 + num(p.fixed), { volume: c.ev.pv, sourceId: buyer.id, note: idx <= num(p.x) ? `Passed-up sale #${idx} from ${nm(c, buyer.id)}` : `Sale #${idx} from ${nm(c, buyer.id)}` });
}

function monoline(c: Ctx, comp: Component, p: P, buyer: TNode) {
  if (p.onlyFirst && !c.ev.first) return;
  const i = c.tree.paying.findIndex((n) => n.id === buyer.id);
  const above = i < 0 ? [] : c.tree.paying.slice(Math.max(0, i - num(p.n)), i);
  for (const a of above) {
    if (p.requireActive !== false && !a.active) continue;
    credit(c, comp, a.id, (c.ev.pv * num(p.pct)) / 100, { volume: c.ev.pv, sourceId: buyer.id, note: `Line bonus ${num(p.pct)}% (${nm(c, buyer.id)})` });
  }
}

function board(c: Ctx, comp: Component, p: P, buyer: TNode) {
  if (!c.ev.first || buyer.joinIndex <= 0) return;
  const size = Math.max(3, num(p.boardSize));
  if (buyer.joinIndex % size !== 0) return;
  const first = buyer.joinIndex - size + 1;
  const members = c.tree.paying.filter((n) => n.joinIndex >= first && n.joinIndex <= buyer.joinIndex);
  const owner = members[0];
  if (!owner) return;
  const vol = members.reduce((t, n) => t + n.pv, 0);
  credit(c, comp, owner.id, num(p.ownerPayout) + (vol * num(p.ownerPct)) / 100, { volume: vol, sourceId: buyer.id, note: `Board ${buyer.joinIndex / size} completed`, sub: `b${buyer.joinIndex / size}` });
  st(c, owner.id).reentries++;
}

function extra(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const t = String(p.trigger);
  const ev = c.ev;
  const before = st(c, buyer.id).pvTotal;
  const hit = t === "any_order" || (t === "first_order" && ev.first) || (t === "repurchase" && !ev.first) || (t === "milestone" && before < num(p.milestonePV) && before + ev.pv >= num(p.milestonePV));
  if (!hit || ev.pv < num(p.minOrderPV)) return;
  const to = p.to === "buyer" ? buyer : p.to === "parent" ? (buyer.parentId != null ? c.tree.get(buyer.parentId) : undefined) : c.tree.sponsorUp(buyer.id)[0];
  if (!to || (p.requireActive !== false && !to.active && to.id !== buyer.id)) return;
  const amt = p.mode === "fixed" ? num(p.value) : (ev.pv * num(p.value)) / 100;
  credit(c, comp, to.id, amt, { volume: ev.pv, sourceId: buyer.id, note: `${String(p.name || "Bonus")} (${nm(c, buyer.id)})` });
}

function matching(c: Ctx, comp: Component, p: P, base: Payout[]) {
  const pcts = lst(p, "pcts");
  for (const e of base) {
    if (e.kind === "matching") continue;
    let lvl = 0;
    for (const a of c.tree.sponsorUp(e.memberId)) {
      if (p.requireActive !== false && !a.active) continue;
      lvl++;
      if (lvl > pcts.length) break;
      if (a.rankNo < num(p.minRank)) continue;
      credit(c, comp, a.id, (e.amount * num(pcts[lvl - 1])) / 100, { sourceId: e.memberId, note: `Matching ${num(pcts[lvl - 1])}% of ${inr(e.amount)} earned by ${nm(c, e.memberId)}`, sub: `${e.memberId}:${e.component}` });
    }
  }
}

export const isLegComponent = (t: string) => t === "binary" || t === "trinary";

/** Runs the whole plan for ONE paid order (or joining order). Mutates `state`, returns the money to credit. */
export function evaluateEvent(plan: Plan, tree: Tree, state: State, ev: Event): Payout[] {
  const buyer = tree.get(ev.memberId);
  const c: Ctx = { plan, tree, state, ev, out: [], rankCaps: plan.components.some((x) => x.type === "rank_cap") };
  if (!buyer || !(ev.pv > 0)) return [];
  for (const comp of plan.components) {
    const p = resolved(comp);
    switch (comp.type) {
      case "binary":
      case "trinary": {
        if (!ev.first && !plan.rules.repurchaseCounts) break;
        const sponsors = plan.rules.spillEligible ? null : new Set(tree.sponsorUp(buyer.id).map((x) => x.id));
        for (const { node: a, leg } of tree.placementUp(buyer.id)) {
          if (!leg || a.noPay || (sponsors && !sponsors.has(a.id))) continue;
          if (comp.type === "binary" && leg === "M") continue;
          const s = st(c, a.id);
          s[leg] = r2(s[leg] + ev.pv);
          (leg === "L" ? (s.tL = r2(s.tL + ev.pv)) : leg === "R" ? (s.tR = r2(s.tR + ev.pv)) : (s.tM = r2(s.tM + ev.pv)));
          (comp.type === "binary" ? binary : trinary)(c, comp, p, a);
        }
        break;
      }
      case "unilevel": levels(c, comp, p, buyer); break;
      case "repurchase": if (!ev.first) levels(c, comp, p, buyer); break;
      case "matrix": matrix(c, comp, p, buyer); break;
      case "direct": direct(c, comp, p, buyer); break;
      case "stairstep": stairstep(c, comp, p, buyer); break;
      case "generation": generation(c, comp, p, buyer); break;
      case "passup": passup(c, comp, p, buyer); break;
      case "monoline": monoline(c, comp, p, buyer); break;
      case "board": board(c, comp, p, buyer); break;
      case "extra": extra(c, comp, p, buyer); break;
      default: break; // matching runs last; pool / rank_cap are cycle-level
    }
  }
  const base = c.out.slice();
  for (const comp of plan.components) if (comp.type === "matching") matching(c, comp, resolved(comp), base);
  st(c, buyer.id).pvTotal = r2(st(c, buyer.id).pvTotal + ev.pv);
  return c.out;
}

/** End of cycle: shares the global pool, flushes carried volume as the plan says. */
export function closeCycle(plan: Plan, tree: Tree, state: State, o: { cycleKey: string; totalPV: number }) {
  const ev: Event = { id: `cyc:${o.cycleKey}`, memberId: 0, pv: 0, first: false };
  const c: Ctx = { plan, tree, state, ev, out: [], rankCaps: false };
  for (const comp of plan.components) {
    const p = resolved(comp);
    if (comp.type === "pool") {
      const pool = (o.totalPV * num(p.pct)) / 100;
      const eligible = tree.all().filter((n) => !n.noPay && n.rankNo >= Math.max(1, num(p.minRank)) && (p.requireActive === false || n.active));
      const shares = (n: TNode) => num(plan.ranks[n.rankNo - 1]?.poolShares);
      const total = eligible.reduce((t, n) => t + shares(n), 0);
      if (pool > 0 && total > 0)
        for (const n of eligible) if (shares(n) > 0) credit(c, comp, n.id, Math.floor(((pool * shares(n)) / total) * 100) / 100, { volume: o.totalPV, note: `Pool: ${shares(n)} of ${total} shares of ${inr(pool)}` });
    }
  }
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
      }
      const t = r2(lose.L + lose.M + lose.R);
      if (t > 0) {
        s.flushed = r2(s.flushed + t);
        flushed.push({ memberId: Number(idStr), ...lose });
      }
    }
  }
  return { payouts: c.out, flushed };
}

// ── helpers shared by the runtime and the UI ────────────────────────────────────────────────────────────────────────
export type Structure = "binary" | "trinary" | "matrix" | "line" | "tree";
/** How members are placed: decides slots in the simulator and the placement rule when someone joins. */
export function structureOf(plan: Plan): Structure {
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

export function validatePlan(plan: Plan): string[] {
  const errs: string[] = [];
  if (!plan.components.length) errs.push("Pick a structure first — a plan needs at least one way to pay.");
  if (plan.components.filter((c) => isLegComponent(c.type)).length > 1) errs.push("Use either a binary or a trinary leg plan, not both.");
  for (const c of plan.components) {
    const p = resolved(c);
    for (const k of ["pct", "fixed", "overridePct", "infinityPct"]) if (num(p[k]) < 0) errs.push(`${c.type}: ${k} can't be negative.`);
    for (const k of ["pcts", "unlock"]) if (lst(p, k).some((x) => x < 0)) errs.push(`${c.type}: percentages can't be negative.`);
  }
  return errs;
}

export type SimMember = {
  id: number; name?: string; total: number; byComp: Record<string, number>;
  L: number; M: number; R: number; tL: number; tM: number; tR: number; matched: number; flushed: number;
  gpv: number; rankNo: number; active: boolean; directs: number; pvCycle: number;
};
export type SimResult = { members: Record<number, SimMember>; payouts: Payout[]; sales: number; totalPaid: number; pct: number; flushedPV: number; warnings: string[] };

/** Plays a whole cycle for a sample tree: every member's joining order (then repeat order) in join order, then the cycle close. */
export function simulate(plan: Plan, nodes: SimNode[]): SimResult {
  const tree = buildTree(plan, nodes);
  const state: State = {};
  const payouts: Payout[] = [];
  for (const n of tree.all().sort((a, b) => a.seq - b.seq)) {
    if (n.pv > 0) payouts.push(...evaluateEvent(plan, tree, state, { id: `j${n.id}`, memberId: n.id, pv: n.pv, first: true }));
    if ((n.repv ?? 0) > 0) payouts.push(...evaluateEvent(plan, tree, state, { id: `r${n.id}`, memberId: n.id, pv: n.repv ?? 0, first: false }));
  }
  const sales = tree.all().reduce((t, n) => t + n.pvCycle, 0);
  const cc = closeCycle(plan, tree, state, { cycleKey: "sim", totalPV: sales });
  payouts.push(...cc.payouts);
  const members: Record<number, SimMember> = {};
  for (const n of tree.all()) {
    const s = state[n.id] ?? newMState();
    members[n.id] = { id: n.id, name: n.name, total: 0, byComp: {}, L: s.L, M: s.M, R: s.R, tL: s.tL, tM: s.tM, tR: s.tR, matched: s.matched, flushed: s.flushed, gpv: n.gpv, rankNo: n.rankNo, active: n.active, directs: n.directs, pvCycle: n.pvCycle };
  }
  for (const p of payouts) {
    const m = members[p.memberId];
    if (!m) continue;
    m.total = r2(m.total + p.amount);
    m.byComp[p.component] = r2((m.byComp[p.component] ?? 0) + p.amount);
  }
  const totalPaid = r2(payouts.reduce((t, p) => t + p.amount, 0));
  const pct = sales > 0 ? r2((totalPaid / sales) * 100) : 0;
  const warnings: string[] = [];
  if (pct > 75) warnings.push(`Payouts are ${pct}% of sales. That is far beyond what a business can sustain — lower the percentages or add caps.`);
  else if (pct > 60) warnings.push(`Payouts are ${pct}% of sales. Above about 60% there is little left for product cost, shipping and your own margin.`);
  return { members, payouts, sales, totalPaid, pct, flushedPV: r2(Object.values(members).reduce((t, m) => t + m.flushed, 0)), warnings };
}
