// THE CONTRACT the wizard UI builds on: what the owner tells us (Intake) → a Plan, plus plain-language text with real numbers.
// Pure. Everything here runs in the browser and on the server.
import { buildTree, evaluateEvent, rankFor, legMinOf } from "./evaluate";
import { describeComponent } from "./describe";
import { defaultParams } from "./params";
import { comp, CYCLE_RANKS, DEFAULT_RULES, STD_RANKS } from "./templates";
import type { Component, ComponentType, Event, Offer, OfferKind, OfferPayouts, ParamValue, Payout, Plan, SimNode, State } from "./types";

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
export function plainSentence(component: Component, params: Record<string, ParamValue>, plan?: Plan): string {
  const p: Plan = plan ?? { components: [], ranks: [], rules: { ...DEFAULT_RULES } };
  return describeComponent({ ...component, params }, p);
}

// ── worked examples ─────────────────────────────────────────────────────────────────────────────────────────────────
export type WorkedExample = { title: string; story: string[]; rows: { label: string; value: string }[] };
type Spec = { id: number; name: string; parent: number | null; side: "L" | "R" | null; sponsor: number | null; offer?: Offer };

/** Runs the real evaluator on a tiny hand-built tree and returns the payouts of the LAST event. */
function run(plan: Plan, specs: Spec[], events: { id: number; offer?: Offer; kind?: Event["kind"]; first: boolean }[]) {
  const nodes: SimNode[] = specs.map((s, i) => ({ id: s.id, parentId: s.parent, sponsorId: s.sponsor, side: s.side, seq: i + 1, pv: s.offer?.pv ?? 0, name: s.name, offerId: s.offer?.id, ageDays: 0 }));
  const tree = buildTree(plan, nodes);
  const state: State = {};
  const all: Payout[][] = [];
  events.forEach((e, i) => all.push(evaluateEvent(plan, tree, state, { id: `ex${i}`, memberId: e.id, pv: e.offer?.pv ?? 0, first: e.first, kind: e.kind ?? (e.first ? "join" : "product"), offerId: e.offer?.id })));
  return { tree, state, last: all[all.length - 1] ?? [], all: all.flat() };
}

const rowsOf = (ps: Payout[], name: (id: number) => string) => ps.map((p) => ({ label: `${name(p.memberId)} — ${p.component === "rank" ? "rank reward" : p.kind}`, value: inr(p.amount) }));

/** Plain-language stories that use THEIR numbers; every figure comes from running the evaluator. */
export function workedExamples(plan: Plan, intake: Intake): WorkedExample[] {
  const out: WorkedExample[] = [];
  const offers = plan.offers?.length ? plan.offers : intake.offers;
  const join = offers.find((o) => o.kind === "joining_pack" || o.kind === "product") ?? offers.find((o) => o.pv > 0);
  const sub = offers.find((o) => o.kind === "subscription");
  const has = (t: ComponentType) => plan.components.some((c) => c.type === t);
  const exPlan: Plan = { ...plan, rules: { ...plan.rules, activePV: 0, minJoinAmount: 0, requireAutoship: false, capDailyAll: 0, capWeeklyAll: 0 }, ranks: plan.ranks };
  const nm = (specs: Spec[]) => (id: number) => specs.find((s) => s.id === id)?.name ?? `#${id}`;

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
    const total = r.last.reduce((t, p) => t + p.amount, 0);
    out.push({
      title: "A new member joins",
      story: [
        `Ravi joins with "${join.name}" — he pays ${inr(join.price)} and ${join.pv.toLocaleString("en-IN")} PV is counted.`,
        "Dev recruited him and he is placed under Dev. Above Dev sit Bhavna and Asha.",
        has("binary") || has("trinary") ? `His ${join.pv.toLocaleString("en-IN")} PV goes up the left leg of his 3 uplines (Dev, Bhavna, Asha) and waits there until it pairs with the other side.` : "His purchase now flows up his sponsor line.",
        r.last.length ? `Right away this pays ${inr(total)} in total — ${join.price > 0 ? `${Math.round((total / join.price) * 1000) / 10}% of his ${inr(join.price)}` : "from a free join"}.` : "No bonus is paid yet on this joining — income starts when volume pairs, renews or is re-ordered.",
      ],
      rows: rowsOf(r.last, nm(specs)),
    });
  }

  // 2. Binary cycles / pairs.
  const bin = plan.components.find((c) => c.type === "binary");
  if (bin && join) {
    const p = { ...defaultParams("binary"), ...bin.params };
    const [a = 1, b = 2] = String(p.cycleRatio).split(":").map(Number);
    const cyc = p.mode === "cycle";
    const nL = cyc ? Math.max(a, b) + 1 : 2;
    const nR = cyc ? Math.min(a, b) : 1;
    const specs: Spec[] = [{ id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join }];
    let id = 2;
    const mk = (side: "L" | "R", count: number) => { let par = 1; for (let i = 0; i < count; i++) { specs.push({ id, name: `${side === "L" ? "Left" : "Right"} ID ${i + 1}`, parent: par, side: i === 0 ? side : "L", sponsor: 1, offer: join }); par = id++; } };
    mk("L", nL);
    mk("R", nR);
    const evs = specs.slice(1).map((s) => ({ id: s.id, offer: join, first: true }));
    const r = run({ ...exPlan, components: [bin] }, specs, evs);
    const asha = r.all.filter((x) => x.memberId === 1);
    const st = r.state[1];
    out.push({
      title: cyc ? `Cycles of ${a + b} IDs` : "Matching the two legs",
      story: [
        `Asha's left leg brings ${nL} ID${nL > 1 ? "s" : ""} and her right leg ${nR} ID${nR > 1 ? "s" : ""}, each ${join.pv.toLocaleString("en-IN")} PV.`,
        cyc ? `One cycle is ${a + b} IDs: ${a} on one leg and ${b} on the other (either leg may be the bigger one). That is ${(a + b) * join.pv} PV.` : `Whatever can be paired is paid; the stronger side keeps the rest.`,
        `She completes ${st?.cycles ?? 0} cycle${(st?.cycles ?? 0) === 1 ? "" : "s"} and earns ${inr(asha.reduce((t, x) => t + x.amount, 0))}.`,
        `Left over and carried: left ${(st?.L ?? 0).toLocaleString("en-IN")} PV, right ${(st?.R ?? 0).toLocaleString("en-IN")} PV${p.carry === "none" ? " — flushed at the cycle close" : ""}.`,
      ],
      rows: [...rowsOf(asha, nm(specs)), { label: "Carry left / right", value: `${st?.L ?? 0} / ${st?.R ?? 0}` }],
    });
  }

  // 3. Spill.
  const sp = plan.components.find((c) => c.type === "spill");
  if (sp && join) {
    const specs: Spec[] = [
      { id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join },
      { id: 2, name: "Bhavna", parent: 1, side: "L", sponsor: 1, offer: join },
      { id: 3, name: "Chirag", parent: 1, side: "R", sponsor: 1, offer: join },
      { id: 4, name: "Dev", parent: 2, side: "L", sponsor: 2, offer: join },
    ];
    const r = run({ ...exPlan, components: [sp] }, specs, specs.map((s) => ({ id: s.id, offer: join, first: true })));
    const a = r.all.filter((x) => x.memberId === 1);
    out.push({
      title: "Spill income",
      story: [
        "Asha recruited Bhavna (left) and Chirag (right). Bhavna then recruits Dev, who lands under Bhavna — in Asha's team, but not recruited by Asha.",
        `That is a spill ID for Asha. Because she already has ${num(resolvedP(sp).startLeft)} left and ${num(resolvedP(sp).startRight)} right member${num(resolvedP(sp).startLeft) + num(resolvedP(sp).startRight) > 2 ? "s" : ""}, she earns ${inr(a.reduce((t, x) => t + x.amount, 0))}.`,
        `Every spill ID after the start rule is met pays the same.`,
      ],
      rows: rowsOf(a, nm(specs)),
    });
  }

  // 4. Subscription renewal.
  if (sub) {
    const specs: Spec[] = [
      { id: 1, name: "Asha", parent: null, side: null, sponsor: null, offer: join ?? sub },
      { id: 2, name: "Bhavna", parent: 1, side: "L", sponsor: 1, offer: join ?? sub },
      { id: 3, name: "Ravi", parent: 2, side: "L", sponsor: 2, offer: join ?? sub },
    ];
    const r = run(exPlan, specs, [{ id: 3, offer: sub, first: false, kind: "renewal" }]);
    const total = r.last.reduce((t, p) => t + p.amount, 0);
    out.push({
      title: `A ${sub.cycle ?? "monthly"} renewal`,
      story: [`Ravi renews "${sub.name}" for ${inr(sub.price)} (${sub.pv.toLocaleString("en-IN")} PV).`, plan.rules.repurchaseCounts ? "Renewals count as repeat volume: they feed the levels and the legs of his uplines." : "Renewals keep him active but do not pay his uplines.", `This renewal pays ${inr(total)} in total.`],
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
    out.push({ title: "A customer buys a product", story: [`A customer Asha brought buys "${prod.name}" for ${inr(prod.price)}.`, `Asha earns ${inr(r.last.reduce((t, p) => t + p.amount, 0))} as her margin.`], rows: rowsOf(r.last, nm(specs)) });
  }

  // 6. Ranks.
  if (plan.ranks.length) {
    out.push({
      title: "Ranks and rewards",
      story: plan.ranks.map((k, i) => {
        const bits = [num(k.minCycles) && `${num(k.minCycles)} matched cycles`, num(k.minDirects) && `${num(k.minDirects)} directs`, num(k.minLegDirects) && `${num(k.minLegDirects)} directs on each leg`, num(k.minGroupPV) && `${num(k.minGroupPV).toLocaleString("en-IN")} group PV`, num(k.minPersonalPV) && `${num(k.minPersonalPV)} personal PV`, num(k.minActiveMonths) && `${num(k.minActiveMonths)} active months`].filter(Boolean).join(", ");
        const perks = [num(k.rewardCash) && `${inr(num(k.rewardCash))} reward`, num(k.boostPct) && `+${num(k.boostPct)}% on all bonuses`, num(k.capLift) && `caps raised by ${inr(num(k.capLift))}`].filter(Boolean).join(", ");
        return `${i + 1}. ${k.name}: ${bits || "no conditions"}${perks ? ` → ${perks}` : ""}.`;
      }),
      rows: plan.ranks.map((k, i) => ({ label: `Rank ${i + 1} · ${k.name}`, value: rankFor(plan.ranks, { gpv: 1e12, directs: 1e6, pv: 1e6, cycles: num(k.minCycles), legMin: 1e6, activeMonths: 1e6 }) >= i + 1 ? "reachable" : "check conditions" })),
    });
  }
  void legMinOf;
  return out;
}
const resolvedP = (c: Component) => ({ ...defaultParams(c.type), ...c.params });
