// Pure helpers for the visual demo (ready plans) and the live test bench (custom plans). All money comes from the real evaluator.
import { simulate, type SimMember, type SimResult } from "../engine/evaluate";
import { resolved, TYPE_LABEL } from "../engine/params";
import type { Component, Msg, Payout, Plan, SimNode } from "../engine/types";
import type { GNode } from "./genealogy";
import { inr, sampleNodes } from "./model";

export type DemoOffer = { id: string; name: string; price: number; pv: number; kind: string; binaryValue?: number; direct?: number; spill?: number };
/** "Binary ₹500 · Direct ₹100 · Spill ₹100": what a product pays, shown on the node. */
export const offerMeta = (o: DemoOffer): string => [o.binaryValue ? `Bin ${inr(o.binaryValue)}` : "", o.direct ? `Direct ${inr(o.direct)}` : "", o.spill ? `Spill ${inr(o.spill)}` : ""].filter(Boolean).join(" · ");
export const compLabel = (c: Component) => (c.type === "extra" ? String(c.params.name ?? "Custom bonus") : TYPE_LABEL[c.type]);
const num = (v: unknown) => Number(v) || 0;

/** The plan's own offers (a template's numbers), else the owner's, else one sample pack. */
export function demoOffers(plan: Plan, fallback: DemoOffer[]): DemoOffer[] {
  if (plan.offers?.length) return plan.offers.map((o) => ({ id: o.id, name: o.name, price: o.price, pv: o.pv, kind: o.kind, binaryValue: o.binaryValue, direct: o.payouts.directBonus, spill: o.payouts.spillPayout }));
  if (fallback.length) return fallback;
  return [{ id: "demo-pack", name: "Starter pack", price: 2500, pv: 2500, kind: "joining_pack" }];
}
export const joinable = (os: DemoOffer[]) => { const j = os.filter((o) => o.kind !== "subscription"); return j.length ? j : os; };

/** A sample team for a ready plan: left/right tree for binary, level tree for the rest, packs rotated so per-pack payouts show. */
export function demoNodes(plan: Plan, offers: DemoOffer[]): GNode[] {
  const j = joinable(offers);
  const base = sampleNodes(plan, 11, j[0]!.pv, 0);
  return base.map((n, i) => {
    const o = j[i % j.length]!;
    return { id: n.id, parentId: n.parentId, sponsorId: n.sponsorId, side: n.side, seq: n.seq, pv: o.pv, repv: Math.round(o.pv / 2), name: n.name, offerId: o.id, label: o.name, price: o.price };
  });
}

export type DemoEvent = { kind: "join" | "repeat"; id: number; name: string; pkg: string; price: number; side: string | null; pts: number };
export function demoEvents(nodes: GNode[], offers: DemoOffer[]): DemoEvent[] {
  const ev: DemoEvent[] = nodes.map((n) => ({ kind: "join", id: n.id, name: n.name, pkg: n.label ?? "", price: n.price ?? 0, side: n.side, pts: n.pv }));
  const rep = nodes.filter((n) => n.id !== 1 && (n.repv ?? 0) > 0).slice(0, 3);
  void offers;
  for (const n of rep) ev.push({ kind: "repeat", id: n.id, name: n.name, pkg: n.label ?? "", price: n.price ?? 0, side: n.side, pts: n.repv ?? 0 });
  return ev;
}

export type DemoLine = { who: string; amt: number; msg: Msg; note: string };
export type DemoStep = { visible: GNode[]; res: SimResult; lines: DemoLine[]; more: number; fresh: number | null };
/** Results after each event, computed with the real evaluator; lines = payouts that only appeared at this step. */
export function demoSteps(plan: Plan, nodes: GNode[], events: DemoEvent[]): DemoStep[] {
  const out: DemoStep[] = [];
  const joined = new Set<number>();
  const repeated = new Set<number>();
  let prev = new Set<string>();
  const empty = simulate(plan, [{ id: 1, parentId: null, sponsorId: null, side: null, seq: 0, pv: 0, noPay: true }]);
  out.push({ visible: [], res: empty, lines: [], more: 0, fresh: null });
  for (const e of events) {
    if (e.kind === "join") joined.add(e.id); else repeated.add(e.id);
    const vis = nodes.filter((n) => joined.has(n.id));
    const sim: SimNode[] = vis.map((n) => ({ ...n, repv: repeated.has(n.id) ? n.repv : 0 }));
    const res = simulate(plan, sim);
    const name = (id: number) => nodes.find((n) => n.id === id)?.name ?? `#${id}`;
    const fresh = res.payouts.filter((p: Payout) => !prev.has(p.key) && p.amount > 0);
    const lines = fresh.slice(0, 8).map((p) => ({ who: name(p.memberId), amt: p.amount, msg: p.noteMsg, note: p.note }));
    prev = new Set(res.payouts.map((p) => p.key));
    out.push({ visible: vis, res, lines, more: Math.max(0, fresh.length - 8), fresh: e.kind === "join" ? e.id : null });
  }
  return out;
}

// ---- test bench ----
export type Hint = { level: "warn" | "info" | "ok"; text: string };
const CAPKEY: Record<string, string> = { capDaily: "daily cap", capWeekly: "weekly cap", capCycle: "cycle cap" };

export function warningsFor(plan: Plan, res: SimResult, nodes: SimNode[]): Hint[] {
  const w: Hint[] = [];
  const members = Object.values(res.members);
  if (nodes.length <= 2) w.push({ level: "info", text: "Add a few members and the checks will start. A team of 10 or more shows most behaviour." });
  if (res.pct > 55) w.push({ level: "warn", text: `Payouts are ${Math.round(res.pct)}% of sales. That is too high for most businesses. Lower a percentage or add a cap.` });
  else if (res.sales > 0) w.push({ level: "ok", text: `Payouts are ${Math.round(res.pct)}% of sales. That looks affordable.` });
  for (const c of plan.components) {
    if (c.type === "rank_cap") continue;
    const p = resolved(c);
    const paid = res.payouts.filter((x) => x.component === c.id).reduce((t, x) => t + x.amount, 0);
    if (nodes.length > 4 && paid === 0) w.push({ level: "warn", text: `${compLabel(c)} has paid nothing yet. Its conditions may never be met by this team: check "Qualify" for it, or add the orders it needs.` });
    for (const k of Object.keys(CAPKEY)) {
      const cap = num(p[k]);
      if (cap > 0 && paid > 0) {
        const hit = members.some((m) => (m.byComp[c.id] ?? 0) >= cap - 0.01);
        w.push(hit ? { level: "ok", text: `${compLabel(c)}: someone reached the ${CAPKEY[k]} of ${inr(cap)}, so the cap works.` } : { level: "info", text: `${compLabel(c)}: nobody has reached the ${CAPKEY[k]} of ${inr(cap)} yet. Add more members to test it.` });
      }
    }
    if (c.type === "spill" && paid === 0 && nodes.length > 3 && !nodes.some((n) => n.parentId != null && n.sponsorId != null && n.parentId !== n.sponsorId)) w.push({ level: "info", text: "Spill income has not happened: everyone sits under the person who invited them. Use \"Invited by\" to place someone under another member." });
  }
  const inactive = members.filter((m) => !m.active && m.pvCycle > 0 && nodes.find((n) => n.id === m.id && !n.noPay));
  if (plan.rules.activePV > 0 && inactive.length) w.push({ level: "info", text: `${inactive.length} member${inactive.length > 1 ? "s are" : " is"} not active: they bought under ${plan.rules.activePV.toLocaleString("en-IN")} points, so they earn nothing.` });
  if (res.flushedPV > 0) w.push({ level: "info", text: `${res.flushedPV.toLocaleString("en-IN")} points expired (flushed) at the cycle close. That is by design if carry is switched off.` });
  return w;
}

/** Why a member earned what they earned versus what the owner expected. */
export function checkExpectation(plan: Plan, m: SimMember, expected: number): { ok: boolean; diff: number; hints: string[] } {
  const diff = Math.round((m.total - expected) * 100) / 100;
  const hints: string[] = [];
  if (Math.abs(diff) <= 0.5) return { ok: true, diff: 0, hints };
  if (diff < 0) {
    if (plan.rules.activePV > 0 && !m.active) hints.push(`${m.name ?? "They"} is not active: they must buy ${plan.rules.activePV.toLocaleString("en-IN")} points a cycle. Lower "active" points or add a purchase.`);
    for (const c of plan.components) {
      const p = resolved(c);
      for (const k of Object.keys(CAPKEY)) if (num(p[k]) > 0 && (m.byComp[c.id] ?? 0) >= num(p[k]) - 0.01) hints.push(`${compLabel(c)} hit its ${CAPKEY[k]} of ${inr(num(p[k]))}. Raise the cap if you expected more.`);
      if (c.type === "binary" && (num(p.reqLeft) > 0 || num(p.reqRight) > 0)) hints.push(`Binary needs ${num(p.reqLeft)} direct on the left and ${num(p.reqRight)} on the right. Check "Direct members needed" in Qualify.`);
      if (c.type === "binary" && p.mode === "cycle") hints.push(`Cycles need ${String(p.cycleRatio)} IDs. A partial cycle pays nothing yet, so the ratio decides the amount.`);
      if (c.type === "binary" && p.mode !== "cycle" && num(p.pct) > 0) hints.push(`Binary pays ${num(p.pct)}% of matched points. Raise the percentage or the points per pack if you expected more.`);
    }
    if (m.L > 0 || m.R > 0 || m.M > 0) hints.push(`${[m.L && `${m.L.toLocaleString("en-IN")} on the left`, m.M && `${m.M.toLocaleString("en-IN")} in the middle`, m.R && `${m.R.toLocaleString("en-IN")} on the right`].filter(Boolean).join(" and ")} points are saved as carry: the weaker side has not matched them yet.`);
    if (m.flushed > 0) hints.push(`${m.flushed.toLocaleString("en-IN")} points expired. Change "Unmatched volume" to carry forward if they should be kept.`);
  } else {
    const top = Object.entries(m.byComp).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    for (const [id, v] of top) { const c = plan.components.find((x) => x.id === id); if (c) hints.push(`${compLabel(c)} paid ${inr(v)}. If that is more than you expected, lower its percentage or add a cap.`); }
    if (m.flushed === 0 && !top.length) hints.push("Another bonus is paying this member. Open the member to see every payout.");
  }
  if (!hints.length) hints.push("Open the member and read each payout line. The line that does not match your expectation shows which setting to change.");
  return { ok: false, diff, hints: [...new Set(hints)].slice(0, 5) };
}

/** Reasons a member earned nothing. */
export function whyZero(plan: Plan, m: SimMember, hasKids: boolean): string[] {
  const r: string[] = [];
  if (!hasKids) r.push("Nobody is placed under this member yet, so no team volume reaches them.");
  if (plan.rules.activePV > 0 && !m.active) r.push(`Not active: bought less than ${plan.rules.activePV.toLocaleString("en-IN")} points this cycle.`);
  for (const c of plan.components) {
    const p = resolved(c);
    if (c.type === "binary" && hasKids && (num(p.reqLeft) > 0 || num(p.reqRight) > 0)) r.push(`Binary needs ${num(p.reqLeft)} direct on the left and ${num(p.reqRight)} on the right.`);
    if ((m.L > 0 || m.R > 0) && m.matched === 0 && m.cycles === 0) r.push("Points have arrived on one side only. Binary pays when both sides have points.");
  }
  if (!r.length) r.push("The plan's conditions are not met yet for this member.");
  return [...new Set(r)];
}

export const hasCycleMode = (plan: Plan) => plan.components.some((c) => c.type === "binary" && resolved(c).mode === "cycle");
