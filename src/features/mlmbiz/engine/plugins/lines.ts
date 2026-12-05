// Plugins that pay up a line of members: unilevel, repurchase, upline_levels (fully flexible), matrix, generation, stair-step,
// matching bonus, pass-up, single line, board.
import { credit, gateOf, lst, nm, num, offerById, r2, st, type Ctx, type P } from "../core";
import { M } from "../messages/en";
import { PARAM_DEFS, GATE, type ParamDef } from "../params";
import type { Component, GateSpec, TNode } from "../types";
import { chainExample, levelsDiagram, pctList, seq, sentence, you } from "./util";
import { register } from "./registry";

/** Sponsor-line levels: unilevel and repurchase. Compression skips inactive members; unlock needs N directs per level. */
function levels(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const basePcts = lst(p, "pcts");
  const unlock = lst(p, "unlock");
  const nLevels = basePcts.length;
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
        credit(c, comp, a.id, (v * num(p.infinityPct)) / 100, { volume: v, sourceId: buyer.id, msg: M("note.infinity", { pct: num(p.infinityPct), who: nm(c, buyer.id) }), sub: "inf" });
        infinityDone = true;
      }
      if (infinityDone) break;
      continue;
    }
    if (skip || a.directs < num(unlock[lvl - 1])) continue;
    const pcts = offerById(c, a.offerId)?.payouts.levelPcts ?? basePcts;
    credit(c, comp, a.id, (v * num(pcts[lvl - 1])) / 100, { volume: v, sourceId: buyer.id, msg: M("note.level", { lvl, pct: num(pcts[lvl - 1]), pv: v, who: nm(c, buyer.id) }) });
  }
}

const levelDesc = (p: P, key: "desc.unilevel" | "desc.repurchase") => {
  const pcts = lst(p, "pcts");
  return sentence(seq(
    M(key, { n: pcts.length, list: pctList(pcts) }),
    key === "desc.unilevel" && p.compress ? M("desc.compress") : null,
    key === "desc.unilevel" && lst(p, "unlock").some((x) => x > 0) ? M("desc.unlock") : null,
    key === "desc.unilevel" && num(p.infinityPct) ? M("desc.infinity", { pct: num(p.infinityPct) }) : null,
  ), p);
};

register({
  type: "unilevel", label: M("comp.unilevel"), paramDefs: PARAM_DEFS.unilevel!,
  costWeight: (p) => 1500 + Math.max(0, num(p.levels) - 5) * 150,
  evaluate: levels,
  describe: (plan, comp, p) => levelDesc(p, "desc.unilevel"),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: (plan, comp, p) => levelsDiagram(lst(p, "pcts").length, M("dia.pct_each")),
});
register({
  type: "repurchase", label: M("comp.repurchase"), paramDefs: PARAM_DEFS.repurchase!,
  costWeight: (p) => 1300 + Math.max(0, num(p.levels) - 5) * 150,
  evaluate: (c, comp, p, buyer) => { if (!c.ev.first) levels(c, comp, p, buyer); },
  describe: (plan, comp, p) => levelDesc(p, "desc.repurchase"),
  example: (plan, comp) => chainExample(plan, comp, { first: false }),
  diagram: (plan, comp, p) => levelsDiagram(lst(p, "pcts").length, M("dia.repeat_orders")),
});

// ── upline_levels: the general version — per-level mode / value / gate, sponsor OR placement line, unlimited depth ──
const GATE_CODES: GateSpec["requires"][] = ["none", "pair_made", "legs_directs", "rank"];
const UPLINE_DEFS: ParamDef[] = [
  { key: "line", label: "Paid up the", kind: "select", group: "core", def: "sponsor", options: [{ value: "sponsor", label: "Sponsor line (who recruited whom)" }, { value: "placement", label: "Placement line (position in the tree)" }] },
  { key: "levels", label: "Level rows", kind: "number", group: "core", min: 1, max: 30, def: 5 },
  { key: "modes", label: "Each level pays (0 = %, 1 = ₹)", kind: "list", group: "core", lenKey: "levels", min: 0, max: 1, step: 1, def: [0, 0, 0, 0, 0] },
  { key: "values", label: "Value per level (% or ₹)", kind: "list", group: "core", lenKey: "levels", min: 0, step: 0.5, def: [10, 5, 3, 2, 1] },
  { key: "gates", label: "Level condition (0 none · 1 pair made · 2 directs per leg · 3 rank)", kind: "list", group: "qual", lenKey: "levels", min: 0, max: 3, step: 1, def: [0, 0, 0, 0, 0] },
  { key: "directIncome", label: "Level 1 is direct income (on/off)", kind: "bool", group: "core", def: true, help: "Off: the first level pays nothing but still counts as a level." },
  { key: "repeatLast", label: "Repeat the last level for ever", kind: "bool", group: "core", def: false, help: "Unlimited depth: every member beyond the last row earns the last row's value." },
  { key: "events", label: "Pays on", kind: "select", group: "core", def: "any", options: [{ value: "any", label: "Every order" }, { value: "first", label: "Joining orders only" }, { value: "repeat", label: "Repeat orders only" }] },
  { key: "compress", label: "Skip inactive members", kind: "bool", group: "qual", def: false },
  { key: "requireActive", label: "Only pay members who are active", kind: "bool", group: "qual", def: true },
  { key: "gateDirects", label: "Directs needed on each leg (for condition 2)", kind: "number", group: "qual", min: 0, max: 20, def: 1 },
  { key: "gateRank", label: "Rank needed (for condition 3)", kind: "number", group: "qual", min: 1, max: 12, def: 1 },
  { key: "gateHold", label: "Keep earnings until they qualify", kind: "bool", group: "qual", def: true },
  ...PARAM_DEFS.unilevel!.filter((d) => d.key.startsWith("cap")),
];
/** Helper for editors: make the row lists exactly n long, copying the last row ("copy to N levels"). */
export function copyLevels(params: Record<string, number | boolean | string | number[]>, n: number) {
  const out: Record<string, number | boolean | string | number[]> = { ...params, levels: n };
  for (const k of ["modes", "values", "gates"]) {
    const cur = Array.isArray(out[k]) ? (out[k] as number[]) : [];
    out[k] = Array.from({ length: n }, (_, i) => cur[i] ?? cur[cur.length - 1] ?? 0);
  }
  return out;
}
function uplineLevels(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const ev = c.ev;
  const evt = String(p.events ?? "any");
  if ((evt === "first" && !ev.first) || (evt === "repeat" && ev.first)) return;
  const modes = lst(p, "modes");
  const values = lst(p, "values");
  const gates = lst(p, "gates");
  const rows = Math.max(1, values.length);
  const maxLvl = p.repeatLast ? 99 : rows;
  const chain = p.line === "placement" ? c.tree.placementUp(buyer.id).map((x) => x.node) : c.tree.sponsorUp(buyer.id);
  const needActive = p.requireActive !== false;
  const base = gateOf(p);
  let lvl = 0;
  for (const a of chain) {
    const skip = needActive && !a.active;
    if (p.compress && skip) continue;
    lvl++;
    if (lvl > maxLvl) break;
    if (skip || (lvl === 1 && p.directIncome === false)) continue;
    const i = Math.min(lvl, rows) - 1;
    const v = num(values[i]);
    const amount = num(modes[i]) === 1 ? v : (ev.pv * v) / 100;
    const code = GATE_CODES[Math.max(0, Math.min(3, Math.round(num(gates[i]))))]!;
    const gate: GateSpec = code === "none" ? { ...base } : { ...base, requires: code };
    credit(c, comp, a.id, amount, { volume: ev.pv, sourceId: buyer.id, gate, msg: M(num(modes[i]) === 1 ? "note.upline_fixed" : "note.upline_pct", { lvl, v, who: nm(c, buyer.id) }) });
  }
}
register({
  type: "upline_levels", label: M("comp.upline_levels"), paramDefs: UPLINE_DEFS,
  costWeight: (p) => 1700 + Math.max(0, num(p.levels) - 5) * 120 + (p.repeatLast ? 300 : 0) + (lst(p, "gates").some((g) => g > 0) ? 300 : 0),
  evaluate: uplineLevels,
  describe: (plan, comp, p) => {
    const values = lst(p, "values");
    const modes = lst(p, "modes");
    const list = values.map((v, i) => (num(modes[i]) === 1 ? `₹${v}` : `${v}%`)).join(" / ");
    return sentence(seq(
      M("desc.upline_levels", { n: values.length, list, line: p.line === "placement" ? M("desc.line_placement") : M("desc.line_sponsor") }),
      p.repeatLast ? M("desc.upline_repeat", { last: list.split(" / ").pop() ?? "" }) : null,
      p.directIncome === false ? M("desc.upline_no_direct") : null,
      lst(p, "gates").some((g) => g > 0) ? M("desc.upline_gates") : null,
    ), p);
  },
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: (plan, comp, p) => levelsDiagram(lst(p, "values").length, M("dia.per_level"), p.line === "placement" ? "placement" : "sponsor"),
});

// ── matrix ──
function matrix(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const width = Math.max(2, num(p.width));
  const depth = Math.max(1, num(p.depth));
  const pcts = lst(p, "pcts");
  const needActive = p.requireActive !== false;
  const slots = Array.from({ length: depth }, (_, i) => width ** (i + 1)).reduce((x, y) => x + y, 0);
  for (const { node: a, depth: d } of c.tree.placementUp(buyer.id)) {
    if (d > depth) break;
    if (!(needActive && !a.active)) credit(c, comp, a.id, (c.ev.pv * num(pcts[d - 1])) / 100, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.matrix_level", { d, pct: num(pcts[d - 1]), who: nm(c, buyer.id) }) });
    const bonus = num(p.cycleBonus);
    if (c.ev.first && bonus > 0) {
      const count = a.within ?? c.tree.countWithin(a.id, depth);
      if (count > 0 && count % slots === 0) {
        const keep = num(p.reentryPct);
        credit(c, comp, a.id, (bonus * (100 - keep)) / 100, { sourceId: buyer.id, msg: keep ? M("note.matrix_cycle_reentry", { n: count / slots, keep }) : M("note.matrix_cycle", { n: count / slots }), sub: `cyc${count}` });
        if (keep > 0) st(c, a.id).reentries++;
      }
    }
  }
}
register({
  type: "matrix", label: M("comp.matrix"), paramDefs: PARAM_DEFS.matrix!, costWeight: (p) => 2400 + Math.max(0, num(p.depth) - 5) * 150, evaluate: matrix,
  describe: (plan, comp, p) => sentence(M("desc.matrix", { w: num(p.width), d: num(p.depth), list: pctList(lst(p, "pcts")), bonus: num(p.cycleBonus) ? M("desc.matrix_bonus", { amt: num(p.cycleBonus) }) : "" }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: (plan, comp, p) => ({ layout: "tree", nodes: [you, ...Array.from({ length: Math.min(4, num(p.width)) }, (_, i) => ({ id: `c${i}`, label: M("dia.slot", { n: i + 1 }), role: "member" as const }))], edges: Array.from({ length: Math.min(4, num(p.width)) }, (_, i) => ({ from: `c${i}`, to: "you" })) }),
});

// ── stair-step ──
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
        credit(c, comp, a.id, (c.ev.pv * num(p.overridePct)) / 100, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.override", { pct: num(p.overridePct), who: nm(c, buyer.id) }), sub: "ovr" });
      }
      continue;
    }
    if (skip) continue;
    const r = a.rankNo > 0 ? c.plan.ranks[a.rankNo - 1]?.pct ?? 0 : 0;
    if (r > paid) {
      credit(c, comp, a.id, (c.ev.pv * (r - paid)) / 100, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.differential", { rank: c.plan.ranks[a.rankNo - 1]?.name ?? "Rank", pct: r2(r - paid), who: nm(c, buyer.id) }) });
      paid = r;
    }
    if (ba > 0 && a.rankNo >= ba) broke = true;
  }
}
register({
  type: "stairstep", label: M("comp.stairstep"), paramDefs: PARAM_DEFS.stairstep!, costWeight: 2200, evaluate: stairstep,
  describe: (plan, comp, p) => sentence(seq(M("desc.stairstep", { list: plan.ranks.length ? plan.ranks.map((r) => `${r.name} ${r.pct}%`).join(", ") : "—" }), num(p.breakawayRank) ? M("desc.stairstep_break", { rank: num(p.breakawayRank), pct: num(p.overridePct) }) : null), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: () => levelsDiagram(4, M("dia.rank_diff")),
});

// ── generation ──
function generation(c: Ctx, comp: Component, p: P, buyer: TNode) {
  const pcts = lst(p, "pcts");
  let gen = 0;
  for (const a of c.tree.sponsorUp(buyer.id)) {
    if (a.rankNo < num(p.leaderRank) || (p.requireActive !== false && !a.active)) continue;
    gen++;
    if (gen > pcts.length) break;
    credit(c, comp, a.id, (c.ev.pv * num(pcts[gen - 1])) / 100, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.generation", { gen, pct: num(pcts[gen - 1]), who: nm(c, buyer.id) }) });
  }
}
register({
  type: "generation", label: M("comp.generation"), paramDefs: PARAM_DEFS.generation!, costWeight: 1600, evaluate: generation,
  describe: (plan, comp, p) => sentence(M("desc.generation", { list: pctList(lst(p, "pcts")), rank: num(p.leaderRank) }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: () => levelsDiagram(3, M("dia.generation")),
});

// ── matching bonus (runs after everything else) ──
register({
  type: "matching", label: M("comp.matching"), paramDefs: PARAM_DEFS.matching!, costWeight: 1200,
  after: (c, comp, p, base) => {
    const pcts = lst(p, "pcts");
    for (const e of base) {
      if (e.kind === "matching") continue;
      let lvl = 0;
      for (const a of c.tree.sponsorUp(e.memberId)) {
        if (p.requireActive !== false && !a.active) continue;
        lvl++;
        if (lvl > pcts.length) break;
        if (a.rankNo < num(p.minRank)) continue;
        credit(c, comp, a.id, (e.amount * num(pcts[lvl - 1])) / 100, { sourceId: e.memberId, msg: M("note.matching", { pct: num(pcts[lvl - 1]), amt: e.amount, who: nm(c, e.memberId) }), sub: `${e.memberId}:${e.component}` });
      }
    }
  },
  describe: (plan, comp, p) => sentence(M("desc.matching", { list: pctList(lst(p, "pcts")), n: lst(p, "pcts").length }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true, withDirect: true }),
  diagram: () => levelsDiagram(3, M("dia.matching")),
});

// ── pass-up ──
register({
  type: "passup", label: M("comp.passup"), paramDefs: PARAM_DEFS.passup!, costWeight: 900,
  evaluate: (c, comp, p, buyer) => {
    if (!c.ev.first) return;
    const [s, s2] = c.tree.sponsorUp(buyer.id);
    if (!s) return;
    const idx = buyer.directIndex ?? c.tree.sponsorKids(s.id).findIndex((k) => k.id === buyer.id) + 1;
    const to = idx > 0 && idx <= num(p.x) ? s2 : s;
    if (!to || (p.requireActive !== false && !to.active)) return;
    credit(c, comp, to.id, (c.ev.pv * num(p.pct)) / 100 + num(p.fixed), { volume: c.ev.pv, sourceId: buyer.id, msg: idx <= num(p.x) ? M("note.passup_up", { idx, who: nm(c, buyer.id) }) : M("note.passup_keep", { idx, who: nm(c, buyer.id) }) });
  },
  describe: (plan, comp, p) => sentence(M("desc.passup", { x: num(p.x), keep: num(p.pct) ? M("desc.pct", { pct: num(p.pct) }) : M("desc.amt", { amt: num(p.fixed) }) }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: () => levelsDiagram(2, M("dia.passup")),
});

// ── single line ──
register({
  type: "monoline", label: M("comp.monoline"), paramDefs: PARAM_DEFS.monoline!, costWeight: 1000,
  evaluate: (c, comp, p, buyer) => {
    if (p.onlyFirst && !c.ev.first) return;
    const i = c.tree.paying.findIndex((n) => n.id === buyer.id);
    const above = i < 0 ? [] : c.tree.paying.slice(Math.max(0, i - num(p.n)), i);
    for (const a of above) {
      if (p.requireActive !== false && !a.active) continue;
      credit(c, comp, a.id, (c.ev.pv * num(p.pct)) / 100, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.line", { pct: num(p.pct), who: nm(c, buyer.id) }) });
    }
  },
  describe: (plan, comp, p) => sentence(M("desc.monoline", { pct: num(p.pct), n: num(p.n) }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: () => ({ layout: "line", nodes: [{ id: "a", label: M("dia.earlier"), role: "upline" }, { id: "b", label: M("dia.earlier"), role: "upline" }, { id: "n", label: M("dia.newest"), role: "member" }], edges: [{ from: "n", to: "a" }, { from: "n", to: "b" }] }),
});

// ── board ──
register({
  type: "board", label: M("comp.board"), paramDefs: PARAM_DEFS.board!, costWeight: 1500,
  evaluate: (c, comp, p, buyer) => {
    if (!c.ev.first || buyer.joinIndex <= 0) return;
    const size = Math.max(3, num(p.boardSize));
    if (buyer.joinIndex % size !== 0) return;
    const first = buyer.joinIndex - size + 1;
    const members = c.tree.paying.filter((n) => n.joinIndex >= first && n.joinIndex <= buyer.joinIndex);
    const owner = members[0];
    if (!owner) return;
    const vol = members.reduce((t, n) => t + n.pv, 0);
    credit(c, comp, owner.id, num(p.ownerPayout) + (vol * num(p.ownerPct)) / 100, { volume: vol, sourceId: buyer.id, msg: M("note.board", { n: buyer.joinIndex / size }), sub: `b${buyer.joinIndex / size}` });
    st(c, owner.id).reentries++;
  },
  describe: (plan, comp, p) => sentence(M("desc.board", { size: num(p.boardSize), amt: num(p.ownerPayout), extra: num(p.ownerPct) ? M("desc.board_pct", { pct: num(p.ownerPct) }) : "" }), p),
  example: (plan, comp, p) => M("ex.board", { n: num(p.boardSize), amt: num(p.ownerPayout) }),
  diagram: () => ({ layout: "flow", nodes: [{ id: "b", label: M("dia.board"), role: "pool" }, you], edges: [{ from: "b", to: "you", label: M("dia.when_full") }] }),
});
void GATE; void r2;
