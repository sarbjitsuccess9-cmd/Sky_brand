// Plain-language sentences about a plan + worked examples with real numbers (computed by the same engine that pays members).
import { buildTree, evaluateEvent, closeCycle, simulate, newMState } from "./evaluate";
import { resolved } from "./params";
import type { Component, Plan, SimNode, State } from "./types";

const inr = (n: number) => `₹${Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString("en-IN") : (Math.round(n * 100) / 100).toLocaleString("en-IN")}`;
const num = (v: unknown) => Number(v) || 0;
const lst = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
const pctList = (a: number[]) => a.map((x) => `${x}%`).join(" / ");
const capText = (p: Record<string, unknown>) => {
  const o: string[] = [];
  if (num(p.capDaily)) o.push(`${inr(num(p.capDaily))} a day`);
  if (num(p.capWeekly)) o.push(`${inr(num(p.capWeekly))} a week`);
  if (num(p.capCycle)) o.push(`${inr(num(p.capCycle))} a cycle`);
  return o.length ? ` Capped at ${o.join(", ")}.` : "";
};

export function describeComponent(c: Component, plan: Plan): string {
  const p = resolved(c);
  switch (c.type) {
    case "binary": {
      if (p.mode === "cycle") {
        const [a = 1, b = 2] = String(p.cycleRatio).split(":").map(Number);
        const ids = a + b;
        const pay = num(p.fixed) > 0 ? `${inr(num(p.fixed))} per cycle` : `${num(p.pct)}% of the cycle's volume`;
        return `Binary cycles: every ${ids} IDs of ${num(p.pairUnit).toLocaleString("en-IN")} PV (${a}:${b}${a !== b ? " or " + b + ":" + a : ""} on the two legs, either leg may be the bigger) make one cycle and pay ${pay}. Every later cycle pays again; leftovers ${p.carry === "none" ? "are flushed at the cycle close" : "carry forward"}.${capText(p)}`;
      }
      const pay = p.mode === "fixed" ? `${inr(num(p.fixed))} for every ${num(p.pairUnit)} PV pair` : `${num(p.pct)}% of the matched volume`;
      const open = p.opening !== "1:1" ? ` The first pair needs ${p.opening}.` : "";
      const q = num(p.reqLeft) || num(p.reqRight) ? ` Needs ${num(p.reqLeft)} direct on the left and ${num(p.reqRight)} on the right.` : "";
      const carry = p.carry === "none" ? " Unmatched volume is flushed at every cycle close." : p.carry === "limited" ? ` Up to ${num(p.carryMax)} PV per leg is carried forward.` : " Unmatched volume is carried forward.";
      return `Binary: members with a left and a right team earn ${pay}.${open}${q}${carry}${capText(p)}`;
    }
    case "trinary": return `Trinary: with three legs, members earn ${num(p.pct)}% on the volume matched across all three.${capText(p)}`;
    case "unilevel": return `Unilevel: ${lst(p.pcts).length} levels pay ${pctList(lst(p.pcts))} of every order.${p.compress ? " Inactive members are skipped." : ""}${lst(p.unlock).some((x) => x > 0) ? " Deeper levels unlock as you recruit directs." : ""}${num(p.infinityPct) ? ` ${num(p.infinityPct)}% infinity bonus beyond the last level.` : ""}${capText(p)}`;
    case "repurchase": return `Repurchase: repeat orders pay ${pctList(lst(p.pcts))} up ${lst(p.pcts).length} levels.${capText(p)}`;
    case "matrix": return `${num(p.width)}×${num(p.depth)} matrix: spillover fills ${num(p.width)} wide rows; ${pctList(lst(p.pcts))} per level${num(p.cycleBonus) ? `, and ${inr(num(p.cycleBonus))} when the matrix fills` : ""}.${capText(p)}`;
    case "direct": return `Direct bonus: the sponsor earns ${num(p.pct)}% ${p.firstOnly === false ? "of every order" : "on a recruit's first order"}${num(p.fastDays) ? ` (${num(p.fastPct)}% in the first ${num(p.fastDays)} days)` : ""}${num(p.fixed) ? ` plus ${inr(num(p.fixed))}` : ""}.${capText(p)}`;
    case "matching": return `Matching bonus: ${pctList(lst(p.pcts))} of what the team earns, ${lst(p.pcts).length} generations deep.${capText(p)}`;
    case "stairstep": return `Stair-step: ${plan.ranks.length ? plan.ranks.map((r) => `${r.name} ${r.pct}%`).join(", ") : "ranks"} — you earn the difference to the rank below.${num(p.breakawayRank) ? ` Leaders at rank ${num(p.breakawayRank)} break away and pay a ${num(p.overridePct)}% override.` : ""}`;
    case "generation": return `Generation bonus: ${pctList(lst(p.pcts))} from each generation of leaders (rank ${num(p.leaderRank)}+) you build.${capText(p)}`;
    case "passup": return `${num(p.x)}-up: a member's first ${num(p.x)} sales pass up to their sponsor; after that they keep ${num(p.pct) ? `${num(p.pct)}%` : inr(num(p.fixed))}.`;
    case "monoline": return `Single line: everyone is ordered by joining date and each order pays ${num(p.pct)}% to the ${num(p.n)} members before them.${capText(p)}`;
    case "board": return `Board: every ${num(p.boardSize)} joiners fill a board and its owner earns ${inr(num(p.ownerPayout))}${num(p.ownerPct) ? ` + ${num(p.ownerPct)}% of the volume` : ""}.`;
    case "pool": return `Global pool: ${num(p.pct)}% of the company's volume is shared each cycle by rank ${num(p.minRank)} and above, by shares.`;
    case "rank_cap": return `Rank cap: daily income is limited by rank (${plan.ranks.map((r) => `${r.name} ${r.capDaily ? inr(r.capDaily) : "no cap"}`).join(", ") || "set on ranks"}).`;
    case "spill": return `Spill income: when someone recruited by another member is placed under you, you earn ${p.mode === "percent" ? `${num(p.pct)}% of their volume` : `${inr(num(p.fixed))} per spill ID`}${num(p.depth) >= 99 ? "" : ` (${num(p.depth)} level${num(p.depth) > 1 ? "s" : ""} up)`}. It starts once ${num(p.startLeft)} left and ${num(p.startRight)} right member${num(p.startLeft) + num(p.startRight) > 2 ? "s have" : " has"} joined; every spill ID after that pays.${capText(p)}`;
    case "retail": return `Retail margin: the seller earns ${num(p.pct)}% on product purchases by the customers and members they brought${p.includeRenewals ? ", including subscription renewals" : ""}.${capText(p)}`;
    case "slab": return `Turnover slabs: ${lst(p.thresholds).map((t, i) => `${t.toLocaleString("en-IN")} PV → ${num(lst(p.pcts)[i])}%`).join(", ")} of ${p.basis === "personal" ? "personal" : "group"} turnover, paid at each cycle close.${capText(p)}`;
    case "extra": return `${String(p.name)}: ${p.mode === "fixed" ? inr(num(p.value)) : `${num(p.value)}%`} to the ${p.to === "buyer" ? "member who ordered" : p.to === "parent" ? "placement parent" : "sponsor"} when ${p.trigger === "first_order" ? "a new member orders for the first time" : p.trigger === "repurchase" ? "a repeat order comes in" : p.trigger === "milestone" ? `a member's volume reaches ${num(p.milestonePV)} PV` : "any order comes in"}.${num(p.minOrderPV) ? ` Orders of ${num(p.minOrderPV)} PV or more.` : ""}${capText(p)}`;
  }
}

export function describePlan(plan: Plan): string {
  if (!plan.components.length) return "Nothing chosen yet. Pick a structure and we will describe it here in plain words.";
  const parts = plan.components.map((c) => describeComponent(c, plan));
  const r = plan.rules;
  if (plan.ranks.some((k) => num(k.minCycles) || num(k.rewardCash) || num(k.boostPct) || num(k.capLift)))
    parts.push(`Ranks: ${plan.ranks.map((k) => `${k.name}${num(k.minCycles) ? ` at ${num(k.minCycles)} matched cycles` : ""}${num(k.rewardCash) ? ` (${inr(num(k.rewardCash))} reward)` : ""}${num(k.boostPct) ? ` (+${num(k.boostPct)}% on all bonuses)` : ""}`).join(", ")}.`);
  if (num(r.minJoinAmount) > 0) parts.push(`A member joins the plan with a first purchase of at least ${inr(num(r.minJoinAmount))}.`);
  if (r.payout && (r.payout.adminChargePct || r.payout.tdsPct)) parts.push(`${[r.payout.adminChargePct && `${r.payout.adminChargePct}% admin charge`, r.payout.tdsPct && `${r.payout.tdsPct}% TDS`].filter(Boolean).join(" and ")} is deducted from payouts${r.payout.minWithdrawal ? `; minimum withdrawal ${inr(r.payout.minWithdrawal)}` : ""}.`);
  parts.push(`A member is active with ${inr(r.activePV)} of personal PV per ${r.cycle === "daily" ? "day" : r.cycle === "weekly" ? "week" : "month"}. ${r.spillEligible ? "Members placed under you by others' recruiting also earn you income." : "You earn only from members you recruited yourself."}`);
  return parts.join(" ");
}

/** A worked example for one component, computed by the engine itself. */
export function exampleFor(c: Component, plan: Plan): string {
  const p = resolved(c);
  const solo: Plan = { ...plan, components: [{ ...c, params: { ...p, reqLeft: 0, reqRight: 0, reqEach: 0, minPV: 0 } }, ...plan.components.filter((x) => x.type === "rank_cap")] };
  if (c.type === "rank_cap") return "";
  if (c.type === "spill") return `Dev (recruited by Bhavna) is placed under Bhavna. Asha, higher up, already has 1 left and 1 right member — she earns ${p.mode === "percent" ? `${num(p.pct)}% of Dev's volume` : inr(num(p.fixed))} spill income.`;
  if (c.type === "slab") { const th = lst(p.thresholds); const pc = lst(p.pcts); return `A member whose group does ${th[th.length - 1]?.toLocaleString("en-IN")} PV in the cycle earns ${num(pc[pc.length - 1])}% = ${inr(((th[th.length - 1] ?? 0) * num(pc[pc.length - 1])) / 100)}.`; }
  if (c.type === "pool") {
    const pool = (100000 * num(p.pct)) / 100;
    return `If the company does ${inr(100000)} PV in a cycle, ${inr(pool)} goes into the pool and is split by rank shares.`;
  }
  if (c.type === "binary" || c.type === "trinary") {
    const mk = (id: number, parent: number | null, side: "L" | "M" | "R" | null, pv: number): SimNode => ({ id, parentId: parent, sponsorId: parent, side, seq: id, pv, name: `M${id}` });
    const three = c.type === "trinary";
    const cyc = c.type === "binary" && p.mode === "cycle";
    const [ra = 1, rb = 2] = String(p.cycleRatio ?? "1:2").split(":").map(Number);
    const unit = num(p.pairUnit) || 1;
    const vl = cyc ? (Math.max(ra, rb) + 1) * unit : 2000;
    const vr = cyc ? Math.min(ra, rb) * unit : 1400;
    const nodes = [mk(1, null, null, 0), mk(2, 1, "L", vl), mk(3, 1, "R", vr), ...(three ? [mk(4, 1, "M", 1700)] : [])];
    const sp: Plan = { ...solo, rules: { ...plan.rules, activePV: 0 } };
    const tree = buildTree(sp, nodes);
    const state: State = {};
    let paid = 0;
    for (const n of nodes.slice(1)) paid += evaluateEvent(sp, tree, state, { id: `x${n.id}`, memberId: n.id, pv: n.pv, first: true }).reduce((t, x) => t + x.amount, 0);
    const s = state[1] ?? newMState();
    const carry = [s.L && `left ${s.L.toLocaleString("en-IN")}`, s.M && `middle ${s.M.toLocaleString("en-IN")}`, s.R && `right ${s.R.toLocaleString("en-IN")}`].filter(Boolean).join(", ");
    const vols = three ? "Left 2,000, middle 1,700, right 1,400 PV" : `Left ${vl.toLocaleString("en-IN")} PV, right ${vr.toLocaleString("en-IN")} PV`;
    return `${vols} → pays ${inr(paid)}${carry ? `, carries ${carry} PV` : ", carries nothing"}.`;
  }
  // chain scenario: a buyer at the bottom of a line of active uplines, every upline ranked by distance
  const top = plan.ranks.length;
  const chain: SimNode[] = [];
  const N = 9;
  for (let i = 0; i < N; i++) chain.push({ id: i + 1, parentId: i ? i : null, sponsorId: i ? i : null, side: null, seq: i + 1, pv: 0, repv: 0, name: i === 0 ? "L" + (N - 1) : `L${N - 1 - i}`, noPay: false, rank: top ? Math.max(0, Math.min(top, Math.ceil((top * (N - 1 - i)) / (N - 1)) - 0)) : 0 });
  chain[N - 1]!.name = "buyer";
  for (const n of chain) n.pv = n.id === N ? 0 : plan.rules.activePV;
  const sp: Plan = { ...solo, rules: { ...plan.rules } };
  const pre = c.type === "matching" ? [{ id: "direct-x", type: "direct" as const, params: { pct: 10, firstOnly: true } }, solo.components[0]!] : solo.components;
  const sp2: Plan = { ...sp, components: pre };
  const tree = buildTree(sp2, chain.map((n) => ({ ...n, rank: n.rank })));
  const state: State = {};
  const out = evaluateEvent(sp2, tree, state, { id: "x", memberId: N, pv: 1000, first: c.type === "direct" || c.type === "passup" || c.type === "matrix" || c.type === "board" || c.type === "extra" ? true : c.type === "repurchase" ? false : true });
  void closeCycle;
  const mine = out.filter((x) => x.component === c.id);
  if (!mine.length) return c.type === "board" ? `Every ${num(p.boardSize)}th joiner completes a board and the owner earns ${inr(num(p.ownerPayout))}.` : "No payout in the sample chain — raise the percentages or relax the conditions.";
  const total = mine.reduce((t, x) => t + x.amount, 0);
  const shown = mine.slice(0, 5).map((x) => inr(x.amount)).join(" · ");
  return `A ₹1,000 order pays ${shown}${mine.length > 5 ? " …" : ""} up the line — ${inr(total)} in all (${Math.round(total / 10)}% of the order).`;
}

export function exampleForPlan(plan: Plan): string[] {
  return plan.components.filter((c) => c.type !== "rank_cap").map((c) => exampleFor(c, plan)).filter(Boolean);
}
void simulate;
