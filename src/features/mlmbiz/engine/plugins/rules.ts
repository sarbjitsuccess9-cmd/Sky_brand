// custom_rules: runs the payout rules of a SkyPlan file (plan.payoutRules). One rule = when (on) · who gets it · how much · conditions · caps · hold.
// Every rule is paid under its OWN id (caps, held pots and idempotency keys are per rule). Conditions and amounts may use the safe expression language (expr.ts).
import { credit, gateOK, lst, nm, num, ruleComp, st, type Ctx } from "../core";
import { checkExpr, compileExpr, evalExpr, exprNumber, exprTruthy, type Value } from "../expr";
import { makeGet } from "../exprContext";
import { M } from "../messages/en";
import type { CustomRule, GateSpec, RuleWho, TNode } from "../types";
import { register } from "./registry";
import { you } from "./util";

const LEG: Record<string, "L" | "M" | "R"> = { left: "L", middle: "M", right: "R" };
const MAX_LEVEL = 99;

type Target = { node: TNode; level: number };
const inLevels = (lvl: number, w: { levels?: number | "all" | [number, number]; nth?: number }): boolean => {
  if (w.nth) return lvl === w.nth;
  if (w.levels === undefined || w.levels === "all") return true;
  if (Array.isArray(w.levels)) return lvl >= w.levels[0] && lvl <= w.levels[1];
  return lvl <= w.levels;
};

/** Who can earn from this event under this rule (nearest first, with their level in the line). */
function targets(c: Ctx, who: RuleWho, buyer: TNode, repeatLast: boolean): Target[] {
  if (who === "self" || who === "buyer") return [{ node: buyer, level: 0 }];
  if (who === "sponsor") { const s = c.tree.sponsorUp(buyer.id)[0]; return s ? [{ node: s, level: 1 }] : []; }
  if (who === "placement_parent") { const p = c.tree.placementUp(buyer.id)[0]; return p ? [{ node: p.node, level: 1 }] : []; }
  if ("line" in who) {
    const chain = who.line === "placement" ? c.tree.placementUp(buyer.id).map((x) => x.node) : c.tree.sponsorUp(buyer.id);
    const cap = repeatLast || who.levels === "all" || who.levels === undefined ? MAX_LEVEL : Array.isArray(who.levels) ? who.levels[1] : who.levels;
    return chain.slice(0, Math.min(MAX_LEVEL, cap)).map((node, i) => ({ node, level: i + 1 })).filter((t) => inLevels(t.level, repeatLast ? { levels: "all", nth: who.nth } : who));
  }
  if ("leg" in who) {
    const want = LEG[who.leg];
    return c.tree.placementUp(buyer.id).filter((x) => x.leg === want).map((x) => ({ node: x.node, level: x.depth })).filter((t) => inLevels(t.level, who));
  }
  return c.tree.all().filter((n) => !n.noPay && n.rankNo >= who.rank).map((node) => ({ node, level: 0 })); // rank holders (loaded members only)
}

const baseOf = (c: Ctx, of: string, earner: TNode, buyer: TNode, level: number): number => {
  const ev = c.ev;
  switch (of) {
    case "price": return ev.amount ?? ev.pv;
    case "pv": return ev.pv;
    case "binaryValue": case "bv": return ev.bv ?? 0;
    case "cycle_pv": return earner.pvCycle;
    case "group_pv": return earner.gpv;
    default: { // an expression
      if (checkExpr(of)) return 0;
      return exprNumber(evalExpr(compileExpr(of), makeGet(c, { earner, buyer, level })));
    }
  }
};

function amountOf(c: Ctx, r: CustomRule, earner: TNode, buyer: TNode, level: number): number | null {
  const a = r.amount;
  if (a.levels?.length) {
    const rows = a.levels;
    if (level <= 0) return null;
    const row = level <= rows.length ? rows[level - 1]! : a.repeatLast ? rows[rows.length - 1]! : null;
    if (!row) return null;
    return row.fixed !== undefined ? row.fixed : (baseOf(c, a.of ?? "price", earner, buyer, level) * num(row.pct)) / 100;
  }
  if (a.table) { const v = a.table[c.ev.offerId ?? buyer.offerId ?? ""]; return v === undefined ? null : v; }
  if (a.expr) return checkExpr(a.expr) ? null : exprNumber(evalExpr(compileExpr(a.expr), makeGet(c, { earner, buyer, level })));
  if (a.fixed !== undefined) return a.fixed;
  if (a.pct !== undefined) return (baseOf(c, a.of ?? "price", earner, buyer, level) * a.pct) / 100;
  return null;
}

const gateOfRule = (r: CustomRule): GateSpec => ({ requires: r.gate?.requires ?? "none", directs: num(r.gate?.directs), rank: num(r.gate?.rank), hold: r.gate?.hold !== false });
const matches = (r: CustomRule, c: Ctx, buyer: TNode): boolean => {
  const ev = c.ev;
  switch (r.on) {
    case "join": return ev.first;
    case "order": return true;
    case "renewal": return ev.kind === "renewal";
    case "repeat": return !ev.first;
    case "milestone": { const before = c.state[buyer.id]?.pvTotal ?? 0; return before < num(r.milestone) && before + ev.pv >= num(r.milestone); }
    default: return false; // cycle_close / rank_up are handled at the cycle close
  }
};

/** One rule, one event. `buyer` is who bought (or the member itself at cycle close). */
function runRule(c: Ctx, r: CustomRule, buyer: TNode, cycle = false) {
  const comp = ruleComp(r);
  const repeatLast = !!r.amount.repeatLast;
  const gate = gateOfRule(r);
  for (const { node, level } of targets(c, r.who, buyer, repeatLast)) {
    if (node.noPay) continue;
    if (r.directOnly && buyer.sponsorId !== node.id) continue;
    if (r.products?.length && !r.products.includes(c.ev.offerId ?? buyer.offerId ?? "")) continue;
    if (r.nthDirect) {
      const idx = buyer.directIndex ?? (c.tree.sponsorKids(node.id).findIndex((k) => k.id === buyer.id) + 1);
      if ((r.nthDirect.atLeast && idx < r.nthDirect.atLeast) || (r.nthDirect.atMost && idx > r.nthDirect.atMost)) continue;
    }
    if (r.if) {
      if (checkExpr(r.if)) continue;
      if (!exprTruthy(evalExpr(compileExpr(r.if), makeGet(c, { earner: node, buyer, level })) as Value)) continue;
    }
    const amt = amountOf(c, r, node, buyer, level);
    if (amt === null || !(amt > 0)) continue;
    credit(c, comp, node.id, amt, {
      volume: c.ev.pv, sourceId: buyer.id, gate,
      msg: M("note.rule", { name: r.name || r.id, who: nm(c, buyer.id) }),
      sub: level ? `l${level}` : undefined,
      keyOverride: r.once ? `once:${r.id}:${node.id}${cycle || r.who === "self" ? "" : `:${buyer.id}`}` : undefined,
    });
  }
}

register({
  type: "custom_rules", label: M("comp.custom_rules"), paramDefs: [], costWeight: (p) => 800 + 250 * num(p.count),
  evaluate: (c, comp, p, buyer) => {
    for (const r of c.plan.payoutRules ?? []) if (matches(r, c, buyer)) runRule(c, r, buyer);
    void p; void comp;
  },
  closeCycle: (c) => {
    for (const r of c.plan.payoutRules ?? []) {
      if (r.on !== "cycle_close" && r.on !== "rank_up") continue;
      for (const n of c.tree.all()) {
        if (n.noPay) continue;
        if (r.on === "rank_up" && n.rankNo < num(r.rank)) continue;
        runRule(c, { ...r, who: r.who === "self" || r.who === "buyer" ? "self" : r.who, once: r.on === "rank_up" ? true : r.once }, n, true);
      }
    }
  },
  describe: (plan) => M("desc.custom_rules", { n: (plan.payoutRules ?? []).length, names: { k: "list", p: Object.fromEntries((plan.payoutRules ?? []).slice(0, 6).map((r, i) => [`r${i}`, r.name || r.id])) } }),
  example: () => null,
  diagram: (plan) => ({ layout: "flow", nodes: [{ id: "e", label: M("dia.trigger"), role: "member" }, you, ...(plan.payoutRules ?? []).slice(0, 3).map((r) => ({ id: r.id, label: { k: "dia.rule", p: { name: r.name || r.id } } as import("../types").Msg, role: "upline" as const }))], edges: (plan.payoutRules ?? []).slice(0, 3).map((r) => ({ from: "e", to: r.id })) }),
});
void lst; void st; void gateOK;
