// Plain-language sentences about a plan + worked one-liners with real numbers. Every text is a Msg (key + params) so the UI can show
// it in any language (renderMsg(msg, dict)); the string-returning functions render the English defaults.
import { renderMsg, M } from "./messages/en";
import { resolved } from "./params";
import { getPlugin, type Diagram } from "./plugins/registry";
import "./plugins/index";
import type { Component, Msg, Plan } from "./types";

const num = (v: unknown) => Number(v) || 0;

export const describeComponentMsg = (c: Component, plan: Plan): Msg => getPlugin(c.type)?.describe(plan, c, resolved(c)) ?? M("desc.unknown", { type: c.type });
export const describeComponent = (c: Component, plan: Plan): string => renderMsg(describeComponentMsg(c, plan));

const rankItem = (k: Plan["ranks"][number]): Msg =>
  M("plan.rank", { name: k.name, at: num(k.minCycles) ? M("plan.rank_at", { n: num(k.minCycles) }) : "", reward: num(k.rewardCash) ? M("plan.rank_reward", { amt: num(k.rewardCash) }) : "", boost: num(k.boostPct) ? M("plan.rank_boost", { pct: num(k.boostPct) }) : "" });

/** One Msg per sentence of the plan (render each and join with a space). */
export function describePlanMsgs(plan: Plan): Msg[] {
  if (!plan.components.length) return [M("plan.none")];
  const r = plan.rules;
  const out: Msg[] = plan.components.map((c) => describeComponentMsg(c, plan));
  if (plan.ranks.some((k) => num(k.minCycles) || num(k.rewardCash) || num(k.boostPct) || num(k.capLift))) out.push(M("plan.ranks", { list: { k: "list", p: Object.fromEntries(plan.ranks.map((k, i) => [`r${String(i).padStart(2, "0")}`, rankItem(k)])) } }));
  if (num(r.minJoinAmount) > 0) out.push(M("plan.min_join", { amt: num(r.minJoinAmount) }));
  if (r.payout && (r.payout.adminChargePct || r.payout.tdsPct)) {
    const ded: Msg[] = [];
    if (r.payout.adminChargePct) ded.push(M("plan.admin", { pct: r.payout.adminChargePct }));
    if (r.payout.tdsPct) ded.push(M("plan.tds", { pct: r.payout.tdsPct }));
    out.push(M("plan.payout", { ded: { k: "list", p: Object.fromEntries(ded.map((m, i) => [`d${i}`, m])) }, min: r.payout.minWithdrawal ? M("plan.min_withdraw", { amt: r.payout.minWithdrawal }) : "" }));
  }
  out.push(M("plan.active", { pv: r.activePV, cycle: M(`cycle.${r.cycle}`), spill: r.spillEligible ? M("plan.spill_yes") : M("plan.spill_no") }));
  return out;
}
export const describePlan = (plan: Plan): string => describePlanMsgs(plan).map((m) => renderMsg(m)).join(" ");

/** A worked example for one component, computed by the engine itself (null = nothing to show). */
export function exampleForMsg(c: Component, plan: Plan): Msg | null {
  const pl = getPlugin(c.type);
  const p = resolved(c);
  return pl?.example ? pl.example(plan, c, p) : null;
}
export const exampleFor = (c: Component, plan: Plan): string => {
  const m = exampleForMsg(c, plan);
  return m ? renderMsg(m) : "";
};
export const exampleForPlanMsgs = (plan: Plan): Msg[] => plan.components.map((c) => exampleForMsg(c, plan)).filter((x): x is Msg => !!x);
export const exampleForPlan = (plan: Plan): string[] => exampleForPlanMsgs(plan).map((m) => renderMsg(m));

/** What a component looks like, for the UI to draw (nodes / edges / labels as Msgs). */
export const diagramFor = (c: Component, plan: Plan): Diagram | null => getPlugin(c.type)?.diagram?.(plan, c, resolved(c)) ?? null;
