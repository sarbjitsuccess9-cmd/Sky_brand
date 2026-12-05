// Helpers shared by plugin modules: message composition and tiny sample trees for worked examples.
import { buildTree, evaluateEvent } from "../evaluate";
import { M, renderMsg } from "../messages/en";
import { newMState, num, lst, r2, type P } from "../core";
import type { Component, GateSpec, Msg, Plan, SimNode, State } from "../types";
import type { Diagram } from "./registry";

/** Several sentences as one Msg (rendered joined by spaces). Nulls are skipped. */
export const seq = (...m: (Msg | null | undefined | false)[]): Msg => ({ k: "seq", p: Object.fromEntries(m.filter(Boolean).map((x, i) => [`m${String(i).padStart(2, "0")}`, x as Msg])) });
export const pctList = (a: number[]) => a.map((x) => `${x}%`).join(" / ");

/** "Capped at …" sentences for the caps a component carries. */
export const capsMsgs = (p: P): Msg[] => [
  num(p.capDaily) > 0 ? M("desc.cap_day", { amt: num(p.capDaily) }) : null,
  num(p.capWeekly) > 0 ? M("desc.cap_week", { amt: num(p.capWeekly) }) : null,
  num(p.capCycle) > 0 ? M("desc.cap_cycle", { amt: num(p.capCycle) }) : null,
].filter((x): x is Msg => !!x);

/** Sentence about a qualification gate (or null when none). */
export const gateMsg = (g: GateSpec): Msg | null =>
  g.requires === "none" ? null : seq(
    g.requires === "pair_made" ? M("desc.gate_pair") : g.requires === "legs_directs" ? M("desc.gate_legs", { n: g.directs }) : M("desc.gate_rank", { rank: g.rank }),
    g.hold ? M("desc.gate_hold") : M("desc.gate_lose"),
  );

export const gateFromParams = (p: P): GateSpec => ({ requires: (["pair_made", "legs_directs", "rank"].includes(String(p.requires)) ? String(p.requires) : "none") as GateSpec["requires"], directs: num(p.gateDirects), rank: num(p.gateRank), hold: p.gateHold !== false });

/** base sentence + caps + gate, as one Msg. */
export const sentence = (base: Msg, p: P): Msg => seq(base, ...capsMsgs(p), gateMsg(gateFromParams(p)));

const name = (id: number, n: string): Pick<SimNode, "id" | "name"> => ({ id, name: n });
/** A straight line of 9 active members (nearest upline first gets the lowest rank) with a buyer at the bottom; returns what `comp` pays for one ₹1,000 order. */
export function chainExample(plan: Plan, comp: Component, opts: { first: boolean; kind?: "join" | "renewal" | "product"; withDirect?: boolean } = { first: true }): Msg | null {
  const N = 9;
  const top = plan.ranks.length;
  const nodes: SimNode[] = Array.from({ length: N }, (_, i) => ({
    ...name(i + 1, i === N - 1 ? "buyer" : `L${N - 1 - i}`), parentId: i ? i : null, sponsorId: i ? i : null, side: null, seq: i + 1, pv: i === N - 1 ? 0 : plan.rules.activePV, repv: 0,
    rank: top ? Math.max(0, Math.min(top, Math.ceil((top * (N - 1 - i)) / (N - 1)))) : 0,
  }));
  const comps = opts.withDirect ? [{ id: "direct-x", type: "direct" as const, params: { pct: 10, firstOnly: true } }, comp] : [comp];
  const sp: Plan = { ...plan, components: comps, rules: { ...plan.rules, minJoinAmount: 0, requireAutoship: false, capDailyAll: 0, capWeeklyAll: 0 } };
  const tree = buildTree(sp, nodes);
  const state: State = {};
  const out = evaluateEvent(sp, tree, state, { id: "x", memberId: N, pv: 1000, first: opts.first, kind: opts.kind ?? (opts.first ? "join" : "product") });
  const mine = out.filter((x) => x.component === comp.id);
  if (!mine.length) return null;
  const total = mine.reduce((t, x) => t + x.amount, 0);
  return M("ex.chain", { list: mine.slice(0, 5).map((x) => `₹${r2(x.amount).toLocaleString("en-IN")}`).join(" · ") + (mine.length > 5 ? " …" : ""), total: r2(total), pct: Math.round(total / 10) });
}

/** Two legs with volumes on each; returns the pay-out and carry of the top member. */
export function legsExample(plan: Plan, comp: Component, vl: number, vr: number, vm = 0): { paid: number; carry: string; cycles: number } {
  const mk = (id: number, side: "L" | "M" | "R", pv: number): SimNode => ({ id, parentId: 1, sponsorId: 1, side, seq: id, pv, name: `M${id}` });
  const nodes: SimNode[] = [{ id: 1, parentId: null, sponsorId: null, side: null, seq: 1, pv: 0, name: "top" }, mk(2, "L", vl), mk(3, "R", vr), ...(vm ? [mk(4, "M", vm)] : [])];
  const sp: Plan = { ...plan, components: [comp, ...plan.components.filter((x) => x.type === "rank_cap")], rules: { ...plan.rules, activePV: 0, capDailyAll: 0, capWeeklyAll: 0 } };
  const tree = buildTree(sp, nodes);
  const state: State = {};
  let paid = 0;
  for (const n of nodes.slice(1)) paid += evaluateEvent(sp, tree, state, { id: `x${n.id}`, memberId: n.id, pv: n.pv, first: true }).reduce((t, x) => t + x.amount, 0);
  const s = state[1] ?? newMState();
  const carry = [s.L && `L ${s.L.toLocaleString("en-IN")}`, s.M && `M ${s.M.toLocaleString("en-IN")}`, s.R && `R ${s.R.toLocaleString("en-IN")}`].filter(Boolean).join(", ");
  return { paid, carry, cycles: s.cycles };
}

/** Diagram helpers. */
export const you = { id: "you", label: M("dia.you"), role: "you" as const };
export const levelsDiagram = (n: number, label: Msg, line: "sponsor" | "placement" = "sponsor"): Diagram => ({
  layout: "levels",
  nodes: [you, ...Array.from({ length: Math.min(5, Math.max(1, n)) }, (_, i) => ({ id: `l${i + 1}`, label: M("dia.level", { n: i + 1 }), role: "member" as const }))],
  edges: Array.from({ length: Math.min(5, Math.max(1, n)) }, (_, i) => ({ from: `l${i + 1}`, to: "you", label: i === 0 ? label : undefined })).concat(line === "placement" ? [] : []),
});
export { M, renderMsg, lst, num, r2 };
