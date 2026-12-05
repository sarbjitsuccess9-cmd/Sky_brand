// THE CONTRACT the wizard UI builds on: what the owner tells us (Intake) → a Plan, plus plain-language text with real numbers.
// Pure. Everything here runs in the browser and on the server.
import { buildTree, evaluateEvent, rankFor } from "./evaluate";
import { describeComponentMsg } from "./describe";
import { M, renderMsg } from "./messages/en";
import "./plugins/index";
import { defaultParams } from "./params";
import { comp, CYCLE_RANKS, DEFAULT_RULES, STD_RANKS } from "./templates";
import type { Component, ComponentType, Event, Msg, Offer, OfferKind, OfferPayouts, ParamValue, Payout, Plan, SimNode, State } from "./types";

export type { Offer, OfferKind, OfferPayouts } from "./types";

export type RevenueModel = "joining" | "subscription" | "product" | "free" | "mixed";
export type Intake = {
  revenueModel: RevenueModel;
  offers: Offer[]; // joining packs / subscriptions / products / free join — each with its own PV and payout overrides
  minJoinAmount: number; // first purchase must be at least this to join the plan (0 = any)
  hasMinimumActivation: boolean; // members must buy activePVPerCycle each cycle to stay active
  activePVPerCycle: number;
  expectedMembers: number; // drives the capacity tier of the bill
  structures: ComponentType[]; // the building blocks the owner picked (any mix)
  payoutRules: { adminChargePct: number; tdsPct: number; minWithdrawal: number; payoutDay: number };
  weeklyCap?: number; // optional plan-wide ₹ cap per member per week
};

const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);
const num = (v: unknown) => Number(v) || 0;
export const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN")}`;

/** The PV a typical joining purchase carries (first joining pack, else first paid offer, else 1,000). */
export function unitPV(intake: Pick<Intake, "offers">): number {
  const o = intake.offers.find((x) => x.kind === "joining_pack" && x.pv > 0) ?? intake.offers.find((x) => x.pv > 0);
  return o?.pv ?? 1000;
}

/** Sensible starting parameters for one structure, scaled to the owner's own numbers. */
export function defaultsFor(type: ComponentType, intake: Intake): Record<string, ParamValue> {
  const u = unitPV(intake);
  const base = defaultParams(type);
  switch (type) {
    case "binary": return { ...base, mode: "cycle", cycleRatio: "1:2", pairUnit: u, fixed: round10(3 * u * 0.067), reqLeft: 0, reqRight: 0, carry: "forever" };
    case "trinary": return { ...base, pct: 9 };
    case "spill": return { ...base, mode: "fixed", fixed: round10(u * 0.04), startLeft: 1, startRight: 1, depth: 99 };
    case "direct": return { ...base, pct: intake.offers.some((o) => num(o.payouts.directBonus) > 0) ? 0 : 10, fixed: 0, firstOnly: true };
    case "retail": return { ...base, pct: 15, includeRenewals: intake.revenueModel === "subscription" || intake.revenueModel === "mixed" };
    case "repurchase": return { ...base, levels: 5, pcts: [5, 4, 3, 2, 2] };
    case "slab": return { ...base, thresholds: [u * 10, u * 50, u * 200], pcts: [1, 2, 3] };
    case "board": return { ...base, ownerPayout: round10(u * 0.8) };
    case "extra": return { ...base, value: round10(u * 0.04), mode: "fixed" };
    default: return base;
  }
}

/** Owner's answers → a complete, valid Plan. Components get stable ids equal to their type. */
export function intakeToPlan(intake: Intake): Plan {
  const types = [...new Set(intake.structures)];
  const components: Component[] = types.map((t) => comp(t, defaultsFor(t, intake), t));
  const legs = types.includes("binary") || types.includes("trinary");
  const rankish = types.some((t) => ["stairstep", "generation", "pool", "rank_cap"].includes(t));
  const subs = intake.offers.some((o) => o.kind === "subscription");
  return {
    components,
    ranks: types.includes("binary") && !rankish ? CYCLE_RANKS.map((r) => ({ ...r })) : rankish ? STD_RANKS.map((r) => ({ ...r })) : [],
    offers: intake.offers.map((o) => ({ ...o, payouts: { ...o.payouts } })),
    rules: {
      ...DEFAULT_RULES,
      spillEligible: true,
      activePV: intake.hasMinimumActivation ? intake.activePVPerCycle : 0,
      minJoinAmount: intake.minJoinAmount,
      repurchaseCounts: intake.revenueModel !== "joining" && (legs ? true : true),
      cycle: intake.payoutRules.payoutDay === 0 ? "weekly" : "monthly",
      requireAutoship: subs && intake.revenueModel === "subscription",
      ...(intake.weeklyCap ? { capWeeklyAll: intake.weeklyCap } : {}),
      payout: { ...intake.payoutRules },
    },
  };
}

/** One sentence about one component with the owner's current numbers — for the live "your plan in words" panel. */
export function plainSentenceMsg(component: Component, params: Record<string, ParamValue>, plan?: Plan): Msg {
  const p: Plan = plan ?? { components: [], ranks: [], rules: { ...DEFAULT_RULES } };
  return describeComponentMsg({ ...component, params }, p);
}
export const plainSentence = (component: Component, params: Record<string, ParamValue>, plan?: Plan): string => renderMsg(plainSentenceMsg(component, params, plan));

// ── worked examples ─────────────────────────────────────────────────────────────────────────────────────────────────
export type WorkedExampleMsg = { title: Msg; story: Msg[]; rows: { label: Msg; value: string }[] };
export type WorkedExample = { title: string; story: string[]; rows: { label: string; value: string }[] };
type Spec = { id: number; name: string; parent: number | null; side: "L" | "R" | null; sponsor: number | null; offer?: Offer };

/** Runs the real evaluator on a tiny hand-built tree; returns every payout and the state. */
function run(plan: Plan, specs: Spec[], events: { id: number; offer?: Offer; kind?: Event["kind"]; first: boolean }[]) {
  const nodes: SimNode[] = specs.map((s, i) => ({ id: s.id, parentId: s.parent, sponsorId: s.sponsor, side: s.side, seq: i + 1, pv: s.offer?.pv ?? 0, name: s.name, offerId: s.offer?.id, ageDays: 0 }));
  const tree = buildTree(plan, nodes);
  const state: State = {};
  const all: Payout[][] = [];
  events.forEach((e, i) => all.push(evaluateEvent(plan, tree, state, { id: `ex${i}`, memberId: e.id, pv: e.offer?.pv ?? 0, first: e.first, kind: e.kind ?? (e.first ? "join" : "product"), offerId: e.offer?.id })));
  return { tree, state, last: all[all.length - 1] ?? [], all: all.flat() };
}
const sum = (ps: Payout[]) => ps.reduce((t, p) => t + p.amount, 0);
const rowsOf = (ps: Payout[], name: (id: number) => string): WorkedExampleMsg["rows"] => ps.map((p) => ({ label: M("wex.row", { name: name(p.memberId), kind: p.component === "rank" ? M("wex.rank_reward") : M(`comp.${p.kind}`) }), value: inr(p.amount) }));

/** Plain-language stories that use THEIR numbers; every figure comes from running the evaluator. Translatable form. */
export function workedExamplesMsg(plan: Plan, intake: Intake): WorkedExampleMsg[] {
  const out: WorkedExampleMsg[] = [];
  const offers = plan.offers?.length ? plan.offers : intake.offers;
  const join = offers.find((o) => o.kind === "joining_pack" || o.kind === "product") ?? offers.find((o) => o.pv > 0);
  const sub = offers.find((o) => o.kind === "subscription");
  const has = (t: ComponentType) => plan.components.some((c) => c.type === t);
  const exPlan: Plan = { ...plan, rules: { ...plan.rules, activePV: 0, minJoinAmount: 0, requireAutoship: false, capDailyAll: 0, capWeeklyAll: 0 }, ranks: plan.ranks };
  const nm = (specs: Spec[]) => (id: number) => specs.find((s) => s.id === id)?.name ?? `#${id}`;
  const rp = (c: Component) => ({ ...defaultParams(c.type), ...c.params });

  // 1. A new member joins — who earns what.
  if (join && join.pv > 0) {
    const specs: Spec[] = [
      { id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join },
      { id: 2, name: "Bhavna", parent: 1, side: "L", sponsor: 1, offer: join },
      { id: 3, name: "Chirag", parent: 1, side: "R", sponsor: 1, offer: join },
      { id: 4, name: "Dev", parent: 2, side: "L", sponsor: 2, offer: join },
      { id: 5, name: "Ravi", parent: 4, side: "L", sponsor: 4, offer: join },
    ];
    const r = run(exPlan, specs, [{ id: 5, offer: join, first: true }]);
    const total = sum(r.last);
    out.push({
      title: M("wex.join.title"),
      story: [
        M("wex.join.1", { name: join.name, price: join.price, pv: join.pv }),
        M("wex.join.2"),
        has("binary") || has("trinary") ? M("wex.join.3_legs", { pv: join.pv }) : M("wex.join.3_line"),
        r.last.length ? (join.price > 0 ? M("wex.join.4_paid", { total, pct: Math.round((total / join.price) * 1000) / 10, price: join.price }) : M("wex.join.4_free", { total })) : M("wex.join.4_none"),
      ],
      rows: rowsOf(r.last, nm(specs)),
    });
  }

  // 2. Binary: the opening pair, then pairs / cycles.
  const bin = plan.components.find((c) => c.type === "binary");
  if (bin && join) {
    const p = rp(bin);
    const cyc = p.mode === "cycle";
    const opening = !cyc && String(p.opening) !== "1:1";
    const [oa = 1, ob = 2] = String(p.opening).split(":").map(Number);
    const [a = 1, b = 2] = String(p.cycleRatio).split(":").map(Number);
    const nL = cyc ? Math.max(a, b) + 1 : opening ? Math.min(oa, ob) : 2;
    const nR = cyc ? Math.min(a, b) : opening ? Math.max(oa, ob) : 1;
    const specs: Spec[] = [{ id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join }];
    let id = 2;
    const mk = (side: "L" | "R", count: number) => { let par = 1; for (let i = 0; i < count; i++) { specs.push({ id, name: `${side === "L" ? "L" : "R"}${i + 1}`, parent: par, side: i === 0 ? side : "L", sponsor: 1, offer: join }); par = id++; } };
    mk("L", nL);
    mk("R", nR);
    const others = plan.components.filter((c) => c.type === "direct" || (c.type === "spill" && rp(c).spillKind === "own_directs_after"));
    const r = run({ ...exPlan, components: [bin, ...others] }, specs, specs.slice(1).map((s) => ({ id: s.id, offer: join, first: true })));
    const asha = r.all.filter((x) => x.memberId === 1);
    const st = r.state[1];
    const binPaid = sum(asha.filter((x) => x.component === bin.id));
    out.push({
      title: cyc ? M("wex.cycles.title", { ids: a + b }) : opening ? M("wex.opening.title", { ratio: String(p.opening) }) : M("wex.pairs.title"),
      story: [
        M("wex.legs.1", { nL, nR, pv: join.pv }),
        cyc ? M("wex.cycles.2", { ids: a + b, a, b, vol: (a + b) * join.pv }) : opening ? M(p.openingPays === "none" ? "wex.opening.2n" : "wex.opening.2", { ratio: String(p.opening), amt: binPaid }) : M("wex.pairs.2"),
        M("wex.legs.3", { n: st?.cycles ?? 0, amt: binPaid }),
        M("wex.legs.4", { l: st?.L ?? 0, r: st?.R ?? 0, flush: p.carry === "none" ? M("wex.flush_suffix") : "" }),
        others.length ? M("wex.legs.5", { amt: sum(asha) - binPaid, n: nL + nR }) : null,
      ].filter((x): x is Msg => !!x),
      rows: [...rowsOf(asha, nm(specs)), { label: M("wex.carry_row"), value: `${st?.L ?? 0} / ${st?.R ?? 0}` }],
    });
  }

  // 3. Spill.
  const sp = plan.components.find((c) => c.type === "spill");
  if (sp && join) {
    const p = rp(sp);
    if (p.spillKind === "own_directs_after") {
      const n = num(p.afterDirects) + 1;
      const specs: Spec[] = [{ id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join }];
      for (let i = 0; i < n; i++) specs.push({ id: i + 2, name: `ID ${i + 1}`, parent: 1, side: i % 2 ? "R" : "L", sponsor: 1, offer: join });
      const r = run({ ...exPlan, components: [sp] }, specs, specs.slice(1).map((s) => ({ id: s.id, offer: join, first: true })));
      const a = r.all.filter((x) => x.memberId === 1);
      out.push({ title: M("wex.spillown.title"), story: [M("wex.spillown.1", { after: num(p.afterDirects), n }), M("wex.spillown.2", { amt: sum(a) }), M("wex.spillown.3")], rows: rowsOf(a, nm(specs)) });
    } else {
      const specs: Spec[] = [
        { id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join },
        { id: 2, name: "Bhavna", parent: 1, side: "L", sponsor: 1, offer: join },
        { id: 3, name: "Chirag", parent: 1, side: "R", sponsor: 1, offer: join },
        { id: 4, name: "Dev", parent: 2, side: "L", sponsor: 2, offer: join },
      ];
      const r = run({ ...exPlan, components: [sp] }, specs, specs.map((s) => ({ id: s.id, offer: join, first: true })));
      const a = r.all.filter((x) => x.memberId === 1);
      out.push({ title: M("wex.spill.title"), story: [M("wex.spill.1"), M("wex.spill.2", { l: num(p.startLeft), r: num(p.startRight), amt: sum(a) }), M("wex.spill.3")], rows: rowsOf(a, nm(specs)) });
    }
  }

  // 4. Subscription renewal.
  if (sub) {
    const specs: Spec[] = [
      { id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join ?? sub },
      { id: 2, name: "Bhavna", parent: 1, side: "L", sponsor: 1, offer: join ?? sub },
      { id: 3, name: "Ravi", parent: 2, side: "L", sponsor: 2, offer: join ?? sub },
    ];
    const r = run(exPlan, specs, [{ id: 3, offer: sub, first: false, kind: "renewal" }]);
    out.push({
      title: M("wex.renew.title", { cycle: M(`cycle.${sub.cycle ?? "monthly"}`) }),
      story: [M("wex.renew.1", { name: sub.name, price: sub.price, pv: sub.pv }), plan.rules.repurchaseCounts ? M("wex.renew.2_counts") : M("wex.renew.2_not"), M("wex.renew.3", { total: sum(r.last) })],
      rows: rowsOf(r.last, nm(specs)),
    });
  }

  // 5. Product purchase with retail margin.
  const prod = offers.find((o) => o.kind === "product");
  if (prod && has("retail")) {
    const specs: Spec[] = [
      { id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: prod },
      { id: 2, name: "Customer", parent: 1, side: "L", sponsor: 1, offer: prod },
    ];
    const r = run(exPlan, specs, [{ id: 2, offer: prod, first: false, kind: "product" }]);
    out.push({ title: M("wex.product.title"), story: [M("wex.product.1", { name: prod.name, price: prod.price }), M("wex.product.2", { amt: sum(r.last) })], rows: rowsOf(r.last, nm(specs)) });
  }

  // 6. Ranks.
  if (plan.ranks.length) {
    const cond = (k: Plan["ranks"][number]): Msg[] => [num(k.minCycles) && M("wex.cond.cycles", { n: num(k.minCycles) }), num(k.minDirects) && M("wex.cond.directs", { n: num(k.minDirects) }), num(k.minLegDirects) && M("wex.cond.legs", { n: num(k.minLegDirects) }), num(k.minGroupPV) && M("wex.cond.group", { n: num(k.minGroupPV) }), num(k.minPersonalPV) && M("wex.cond.personal", { n: num(k.minPersonalPV) }), num(k.minActiveMonths) && M("wex.cond.months", { n: num(k.minActiveMonths) })].filter((x): x is Msg => !!x);
    const perks = (k: Plan["ranks"][number]): Msg[] => [num(k.rewardCash) && M("wex.perk.reward", { amt: num(k.rewardCash) }), num(k.boostPct) && M("wex.perk.boost", { pct: num(k.boostPct) }), num(k.capLift) && M("wex.perk.caplift", { amt: num(k.capLift) })].filter((x): x is Msg => !!x);
    const list = (ms: Msg[]): Msg | string => (ms.length ? { k: "list", p: Object.fromEntries(ms.map((m, i) => [`i${String(i).padStart(2, "0")}`, m])) } : "");
    out.push({
      title: M("wex.ranks.title"),
      story: plan.ranks.map((k, i) => M("wex.rank_item", { i: i + 1, name: k.name, cond: cond(k).length ? list(cond(k)) : M("wex.cond.none"), perks: perks(k).length ? M("wex.perk_arrow", { list: list(perks(k)) }) : "" })),
      rows: plan.ranks.map((k, i) => ({ label: M("wex.rank_row", { i: i + 1, name: k.name }), value: rankFor(plan.ranks, { gpv: 1e12, directs: 1e6, pv: 1e6, cycles: num(k.minCycles), legMin: 1e6, activeMonths: 1e6 }) >= i + 1 ? "✓" : "?" })),
    });
  }
  return out;
}
const resolvedP = (c: Component) => ({ ...defaultParams(c.type), ...c.params });
void resolvedP;

/** English rendering of workedExamplesMsg (kept for callers that only need strings). */
export function workedExamples(plan: Plan, intake: Intake): WorkedExample[] {
  return workedExamplesMsg(plan, intake).map((e) => ({ title: renderMsg(e.title), story: e.story.map((m) => renderMsg(m)), rows: e.rows.map((r) => ({ label: renderMsg(r.label), value: r.value })) }));
}
