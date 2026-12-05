// Per-event and per-cycle bonuses: direct / fast-start, retail margin, custom extras, spill (two kinds), global pool, turnover slabs, rank cap.
import { credit, lst, nm, num, offerById, r2, type Ctx, type P } from "../core";
import { M } from "../messages/en";
import { PARAM_DEFS } from "../params";
import type { Component, TNode } from "../types";
import { chainExample, levelsDiagram, seq, sentence, you } from "./util";
import { register } from "./registry";

// ── direct ──
register({
  type: "direct", label: M("comp.direct"), paramDefs: PARAM_DEFS.direct!, costWeight: 600,
  evaluate: (c, comp, p, buyer) => {
    if (p.firstOnly !== false && !c.ev.first) return;
    const s = c.tree.sponsorUp(buyer.id)[0];
    if (!s || (p.requireActive !== false && !s.active)) return;
    let pct = num(p.pct);
    if (num(p.fastDays) > 0 && (s.ageDays ?? 0) <= num(p.fastDays)) pct = Math.max(pct, num(p.fastPct));
    const bought = offerById(c, c.ev.offerId ?? buyer.offerId);
    const fixed = c.ev.first ? (bought?.payouts.directBonus ?? num(p.fixed)) : 0;
    const key = pct && fixed ? "note.direct_both" : fixed ? "note.direct_fixed" : "note.direct_pct";
    credit(c, comp, s.id, (c.ev.pv * pct) / 100 + fixed, { volume: c.ev.pv, sourceId: buyer.id, msg: M(key, { pct, fixed, who: nm(c, buyer.id) }) });
  },
  describe: (plan, comp, p) => sentence(M("desc.direct", {
    pct: num(p.pct),
    when: p.firstOnly === false ? M("desc.direct_every") : M("desc.direct_first"),
    fast: num(p.fastDays) ? M("desc.direct_fast", { pct: num(p.fastPct), days: num(p.fastDays) }) : "",
    fixed: num(p.fixed) ? M("desc.direct_plus", { amt: num(p.fixed) }) : "",
  }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: true }),
  diagram: () => ({ layout: "flow", nodes: [{ id: "n", label: M("dia.new_member"), role: "member" }, { id: "s", label: M("dia.sponsor"), role: "upline" }], edges: [{ from: "n", to: "s", label: M("dia.direct") }] }),
});

// ── retail ──
register({
  type: "retail", label: M("comp.retail"), paramDefs: PARAM_DEFS.retail!, costWeight: 800,
  evaluate: (c, comp, p, buyer) => {
    const k = c.ev.kind ?? (c.ev.first ? "join" : "product");
    if (k === "join" || (k === "renewal" && !p.includeRenewals)) return;
    const s = c.tree.sponsorUp(buyer.id)[0];
    if (!s || (p.requireActive !== false && !s.active)) return;
    const pct = offerById(c, s.offerId)?.payouts.repurchasePct ?? num(p.pct);
    credit(c, comp, s.id, (c.ev.pv * pct) / 100, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.retail", { pct, who: nm(c, buyer.id) }) });
  },
  describe: (plan, comp, p) => sentence(M("desc.retail", { pct: num(p.pct), ren: p.includeRenewals ? M("desc.retail_ren") : "" }), p),
  example: (plan, comp) => chainExample(plan, comp, { first: false, kind: "product" }),
  diagram: () => ({ layout: "flow", nodes: [{ id: "c", label: M("dia.customer"), role: "member" }, { id: "s", label: M("dia.seller"), role: "upline" }], edges: [{ from: "c", to: "s", label: M("dia.margin") }] }),
});

// ── extra ──
register({
  type: "extra", label: M("comp.extra"), paramDefs: PARAM_DEFS.extra!, costWeight: 500,
  evaluate: (c, comp, p, buyer) => {
    const t = String(p.trigger);
    const ev = c.ev;
    const before = c.state[buyer.id]?.pvTotal ?? 0;
    const hit = t === "any_order" || (t === "first_order" && ev.first) || (t === "repurchase" && !ev.first) || (t === "milestone" && before < num(p.milestonePV) && before + ev.pv >= num(p.milestonePV));
    if (!hit || ev.pv < num(p.minOrderPV)) return;
    const to = p.to === "buyer" ? buyer : p.to === "parent" ? (buyer.parentId != null ? c.tree.get(buyer.parentId) : undefined) : c.tree.sponsorUp(buyer.id)[0];
    if (!to || (p.requireActive !== false && !to.active && to.id !== buyer.id)) return;
    const amt = p.mode === "fixed" ? num(p.value) : (ev.pv * num(p.value)) / 100;
    credit(c, comp, to.id, amt, { volume: ev.pv, sourceId: buyer.id, msg: M("note.extra", { name: String(p.name || "Bonus"), who: nm(c, buyer.id) }) });
  },
  describe: (plan, comp, p) => sentence(seq(
    M("desc.extra", {
      name: String(p.name), val: p.mode === "fixed" ? M("desc.amt", { amt: num(p.value) }) : M("desc.pct", { pct: num(p.value) }),
      to: p.to === "buyer" ? M("desc.to_buyer") : p.to === "parent" ? M("desc.to_parent") : M("desc.to_sponsor"),
      when: M(`desc.when_${["first_order", "repurchase", "milestone", "any_order"].includes(String(p.trigger)) ? String(p.trigger) : "any_order"}`, { pv: num(p.milestonePV) }),
    }),
    num(p.minOrderPV) ? M("desc.extra_min", { pv: num(p.minOrderPV) }) : null,
  ), p),
  example: (plan, comp, p) => (p.mode === "fixed" ? M("ex.extra_fixed", { amt: num(p.value) }) : M("ex.extra_pct", { pct: num(p.value), amt: r2((1000 * num(p.value)) / 100) })),
  diagram: () => ({ layout: "flow", nodes: [{ id: "e", label: M("dia.trigger"), role: "member" }, you], edges: [{ from: "e", to: "you", label: M("dia.custom") }] }),
});

// ── spill (two kinds) ──
register({
  type: "spill", label: M("comp.spill"), paramDefs: PARAM_DEFS.spill!, costWeight: 1200,
  evaluate: (c, comp, p, buyer) => {
    if (!c.ev.first) return;
    if (p.spillKind === "own_directs_after") {
      // IDs the member recruited HIMSELF after his first `afterDirects` recruits. IDs recruited by others pay him nothing.
      const s = c.tree.sponsorUp(buyer.id)[0];
      if (!s || (p.requireActive !== false && !s.active)) return;
      const idx = buyer.directIndex ?? c.tree.sponsorKids(s.id).findIndex((k) => k.id === buyer.id) + 1;
      if (idx <= num(p.afterDirects)) return;
      // The spill amount belongs to the product the recruited ID BOUGHT (like the direct amount).
      const ov = (offerById(c, c.ev.offerId ?? buyer.offerId) ?? offerById(c, s.offerId))?.payouts.spillPayout;
      if (ov === 0) return;
      const amount = p.mode === "percent" ? (c.ev.pv * num(p.pct)) / 100 : ov ?? num(p.fixed);
      credit(c, comp, s.id, amount, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.spill_own", { n: idx, who: nm(c, buyer.id) }), sub: "own" });
      return;
    }
    const depth = Math.max(1, num(p.depth));
    for (const { node: a, depth: d, leg } of c.tree.placementUp(buyer.id)) {
      if (d > depth) break;
      if (a.id === buyer.sponsorId || !leg || (p.requireActive !== false && !a.active)) continue;
      const base = a.legCount ? { ...a.legCount, [leg]: a.legCount[leg] - 1 } : c.tree.legCountBefore(a.id, buyer.seq);
      if (base.L < num(p.startLeft) || base.R < num(p.startRight)) continue;
      const ov = offerById(c, a.offerId)?.payouts.spillPayout;
      if (ov === 0) continue;
      const amount = p.mode === "percent" ? (c.ev.pv * num(p.pct)) / 100 : ov ?? num(p.fixed);
      credit(c, comp, a.id, amount, { volume: c.ev.pv, sourceId: buyer.id, msg: M("note.spill_placed", { who: nm(c, buyer.id), sponsor: buyer.sponsorId != null ? nm(c, buyer.sponsorId) : "—" }), sub: "spill" });
    }
  },
  describe: (plan, comp, p) => {
    const pay = p.mode === "percent" ? M("desc.pct_of_volume", { pct: num(p.pct) }) : M("desc.amt_per_id", { amt: num(p.fixed) });
    if (p.spillKind === "own_directs_after") return sentence(M("desc.spill_own", { n: num(p.afterDirects), pay }), p);
    return sentence(M("desc.spill_placed", { pay, depth: num(p.depth) >= 99 ? "" : M("desc.depth_up", { n: num(p.depth) }), l: num(p.startLeft), r: num(p.startRight) }), p);
  },
  example: (plan, comp, p) => {
    const amt = p.mode === "percent" ? M("desc.pct_of_volume", { pct: num(p.pct) }) : M("desc.amount", { amt: num(p.fixed) });
    return p.spillKind === "own_directs_after" ? M("ex.spill_own", { n: num(p.afterDirects), next: num(p.afterDirects) + 1, amt }) : M("ex.spill_placed", { amt });
  },
  diagram: (plan, comp, p) => p.spillKind === "own_directs_after"
    ? { layout: "flow", nodes: [you, { id: "d1", label: M("dia.direct_n", { n: 1 }), role: "member" }, { id: "d2", label: M("dia.direct_n", { n: 2 }), role: "member" }, { id: "d3", label: M("dia.direct_n", { n: num(p.afterDirects) + 1 }), role: "member" }], edges: [{ from: "d3", to: "you", label: M("dia.spill") }] }
    : { layout: "tree", nodes: [you, { id: "x", label: M("dia.other_member"), role: "member" }, { id: "n", label: M("dia.new_member"), role: "member" }], edges: [{ from: "n", to: "x", label: M("dia.recruited_by") }, { from: "n", to: "you", label: M("dia.spill") }] },
});

// ── global / leadership pool (cycle close) ──
register({
  type: "pool", label: M("comp.pool"), paramDefs: PARAM_DEFS.pool!, costWeight: 1800,
  closeCycle: (c, comp, p, o) => {
    const pool = (o.totalPV * num(p.pct)) / 100;
    const eligible = c.tree.all().filter((n) => !n.noPay && n.rankNo >= Math.max(1, num(p.minRank)) && (p.requireActive === false || n.active));
    const shares = (n: TNode) => num(c.plan.ranks[n.rankNo - 1]?.poolShares);
    const total = eligible.reduce((t, n) => t + shares(n), 0);
    if (pool > 0 && total > 0)
      for (const n of eligible) if (shares(n) > 0) credit(c, comp, n.id, Math.floor(((pool * shares(n)) / total) * 100) / 100, { volume: o.totalPV, msg: M("note.pool", { shares: shares(n), total, pool: r2(pool) }) });
  },
  describe: (plan, comp, p) => sentence(M("desc.pool", { pct: num(p.pct), rank: num(p.minRank) }), p),
  example: (plan, comp, p) => M("ex.pool", { pv: 100000, amt: (100000 * num(p.pct)) / 100 }),
  diagram: () => ({ layout: "flow", nodes: [{ id: "c", label: M("dia.company_volume"), role: "company" }, { id: "p", label: M("dia.pool"), role: "pool" }, you], edges: [{ from: "c", to: "p", label: M("dia.pct_of_volume") }, { from: "p", to: "you", label: M("dia.by_rank_shares") }] }),
});

// ── turnover slabs (cycle close) ──
register({
  type: "slab", label: M("comp.slab"), paramDefs: PARAM_DEFS.slab!, costWeight: 1000,
  closeCycle: (c, comp, p) => {
    const th = lst(p, "thresholds");
    const pc = lst(p, "pcts");
    for (const n of c.tree.all()) {
      if (n.noPay || (p.requireActive !== false && !n.active)) continue;
      const turnover = p.basis === "personal" ? n.pvCycle : n.gpv;
      let tier = -1;
      th.forEach((t, i) => { if (turnover >= t) tier = i; });
      if (tier >= 0) credit(c, comp, n.id, (turnover * num(pc[tier])) / 100, { volume: turnover, msg: M("note.slab", { tier: tier + 1, pct: num(pc[tier]), pv: turnover }) });
    }
  },
  describe: (plan, comp, p) => sentence(M("desc.slab", { list: lst(p, "thresholds").map((t, i) => `${t.toLocaleString("en-IN")} PV → ${num(lst(p, "pcts")[i])}%`).join(", "), basis: p.basis === "personal" ? M("desc.personal") : M("desc.group") }), p),
  example: (plan, comp, p) => {
    const th = lst(p, "thresholds");
    const pc = lst(p, "pcts");
    const t = th[th.length - 1] ?? 0;
    return M("ex.slab", { pv: t, pct: num(pc[pc.length - 1]), amt: r2((t * num(pc[pc.length - 1])) / 100) });
  },
  diagram: () => levelsDiagram(3, M("dia.slab")),
});

// ── rank cap (flag only: the caps live on the ranks) ──
register({
  type: "rank_cap", label: M("comp.rank_cap"), paramDefs: [], costWeight: 700,
  describe: (plan) => M("desc.rank_cap", { list: plan.ranks.map((r) => `${r.name} ${r.capDaily ? `₹${r.capDaily.toLocaleString("en-IN")}` : "—"}`).join(", ") || "—" }),
  example: () => null,
  diagram: () => ({ layout: "flow", nodes: [you, { id: "cap", label: M("dia.cap"), role: "company" }], edges: [{ from: "you", to: "cap", label: M("dia.daily_cap") }] }),
});
void ({} as Component); void ({} as Ctx); void ({} as P);
