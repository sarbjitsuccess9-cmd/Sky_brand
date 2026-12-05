// Leg-based plugins: binary (pairs, opening pair, ongoing ratio cycles) and trinary.
import { credit, lst, num, offerById, r2, room, st, type Ctx, type P } from "../core";
import { M } from "../messages/en";
import { PARAM_DEFS } from "../params";
import type { Component, TNode } from "../types";
import { chainExample, legsExample, pctList, seq, sentence, you } from "./util";
import { register } from "./registry";

/** Credits the new volume to every placement ancestor's leg, then lets each one match. */
function legs(c: Ctx, comp: Component, p: P, buyer: TNode, match: (c: Ctx, comp: Component, p: P, a: TNode) => void, three: boolean) {
  const { ev, plan } = c;
  if (!ev.first && !plan.rules.repurchaseCounts) return;
  const v = ev.legValue ?? ev.pv; // what the plan counts as leg volume (PV, price, binary value or an expression)
  if (!(v > 0)) return;
  const sponsors = plan.rules.spillEligible ? null : new Set(c.tree.sponsorUp(buyer.id).map((x) => x.id));
  for (const { node: a, leg } of c.tree.placementUp(buyer.id)) {
    if (!leg || a.noPay || (sponsors && !sponsors.has(a.id))) continue;
    if (!three && leg === "M") continue;
    const s = st(c, a.id);
    s[leg] = r2(s[leg] + v);
    if (leg === "L") s.tL = r2(s.tL + v);
    else if (leg === "R") s.tR = r2(s.tR + v);
    else s.tM = r2(s.tM + v);
    match(c, comp, p, a);
  }
}

/** Ongoing ratio cycles: every cycle takes a IDs of `unit` PV from one leg and b from the other (either leg may be the bigger), pays ₹ per cycle or %, leftovers carry. */
function binaryCycles(c: Ctx, comp: Component, p: P, a: TNode) {
  const s = st(c, a.id);
  const [x = 1, y = 2] = String(p.cycleRatio ?? "1:2").split(":").map(Number);
  const lo = Math.min(x, y);
  const hi = Math.max(x, y);
  const unit = Math.max(1, num(p.pairUnit));
  const cycleVol = (lo + hi) * unit;
  const perCycle = offerById(c, a.offerId)?.payouts.pairPayout ?? (num(p.fixed) > 0 ? num(p.fixed) : (cycleVol * num(p.pct)) / 100);
  const take = (L: number, R: number): [number, number] | null => {
    const sm = Math.min(L, R);
    const bg = Math.max(L, R);
    if (sm < lo * unit - 1e-9 || bg < hi * unit - 1e-9) return null;
    return L <= R ? [L - lo * unit, R - hi * unit] : [L - hi * unit, R - lo * unit];
  };
  let count = 0;
  let L = s.L;
  let R = s.R;
  for (let i = 0; i < 100000; i++) {
    const nx = take(L, R);
    if (!nx) break;
    [L, R] = nx;
    count++;
  }
  if (count <= 0) return;
  const rm = room(c, comp, a.id);
  const allowed = perCycle > 0 ? Math.min(count, Math.floor(rm / perCycle + 1e-9)) : count;
  const consume = p.capFlush === "flush" ? count : allowed;
  for (let i = 0; i < consume; i++) {
    const nx = take(s.L, s.R)!;
    [s.L, s.R] = [r2(nx[0]), r2(nx[1])];
  }
  const cyc = s.cycles;
  s.cycles += allowed; // counted before paying so a "pair made" gate on this very payout can see it
  s.matched = r2(s.matched + allowed * cycleVol);
  if (allowed > 0) credit(c, comp, a.id, allowed * perCycle, { volume: allowed * cycleVol, msg: M("note.cycles", { n: allowed, amt: perCycle, ids: lo + hi, a: lo, b: hi }), sub: `cy${cyc}` });
  if (consume > allowed) s.flushed = r2(s.flushed + (consume - allowed) * cycleVol);
}

/**
 * Money legs: each leg holds MONEY (binary value), not people. Pair 1 follows the first ratio of `pairRatios` (default "1:2" — either
 * leg may be the double), every later pair the next ratio (the last one repeats; default "1:1"). A pair consumes the whole weaker leg
 * (and ratio × that from the stronger one) and pays `payPct`% (or a fixed ₹) of the money taken from the WEAKER leg. Leftovers carry.
 * `openingDouble: "weaker"` flips pair 1 so the weaker leg is the double (a different reading of "1:2 either way").
 */
function binaryMoney(c: Ctx, comp: Component, p: P, a: TNode) {
  const s = st(c, a.id);
  if (s.tL < num(p.minLeft) || s.tR < num(p.minRight)) return; // each leg needs this much value before anything pays
  const sched = String(p.pairRatios ?? "1:2,1:1").split(",").map((x) => x.trim()).filter(Boolean);
  const pair = (r: string): [number, number] => { const [x = 1, y = 1] = r.split(":").map(Number); return [Math.min(x, y) || 1, Math.max(x, y) || 1]; };
  const perPair = offerById(c, a.offerId)?.payouts.pairPayout ?? num(p.fixed);
  for (let i = 0; i < 200; i++) {
    const idx = s.cycles;
    const ratio = sched[Math.min(idx, sched.length - 1)] ?? "1:1";
    const [ra, rb] = pair(ratio);
    const weakIsL = s.L <= s.R;
    const w = weakIsL ? s.L : s.R;
    const g = weakIsL ? s.R : s.L;
    const flip = p.openingDouble === "weaker" && idx === 0 && ra !== rb;
    const [kw, kg] = flip ? [rb, ra] : [ra, rb];
    const x = w / kw;
    if (!(w > 1e-9) || g < kg * x - 1e-9) return; // not enough on one side for this pair yet
    let take = w; // money taken from the weaker leg
    // What a pair pays on: the money of the SMALL side of its ratio (a·x, default) or of the LARGE side (b·x) — for 1:1 pairs both are the same.
    const base = (p.payOn === "large" ? rb : ra) * x;
    let pay = perPair > 0 ? perPair : (base * num(p.payPct)) / 100;
    const rm = room(c, comp, a.id);
    if (pay > rm && pay > 0) { // a cap cuts this pair: pay what is allowed and (unless flushing) keep the rest of the money
      const f = rm / pay;
      pay = rm;
      if (p.capFlush !== "flush") take = w * f;
    }
    const gTake = r2(kg * (take / kw));
    take = r2(take);
    if (weakIsL) { s.L = r2(s.L - take); s.R = r2(s.R - gTake); } else { s.R = r2(s.R - take); s.L = r2(s.L - gTake); }
    s.matched = r2(s.matched + take);
    s.opened = true;
    s.cycles += 1;
    credit(c, comp, a.id, pay, { volume: take, msg: perPair > 0 ? M("note.money_pair_fixed", { n: idx + 1, ratio, amt: perPair, matched: take }) : M("note.money_pair", { n: idx + 1, ratio, matched: take, pct: num(p.payPct) }), sub: `p${idx}` });
    if (pay <= 0) return;
  }
}

function binaryMatch(c: Ctx, comp: Component, p: P, a: TNode) {
  const s = st(c, a.id);
  if (a.legDirects.L < num(p.reqLeft) || a.legDirects.R < num(p.reqRight) || a.pvCycle < num(p.minPV)) return;
  if (p.mode === "money") return binaryMoney(c, comp, p, a);
  if (p.mode === "cycle") return binaryCycles(c, comp, p, a);
  const unit = Math.max(1, num(p.unit ?? p.pairUnit));
  const fixedMode = p.mode === "fixed";
  const pct = num(p.pct);
  const fixed = offerById(c, a.offerId)?.payouts.pairPayout ?? num(p.fixed);
  if (!s.opened) {
    const [x = 1, y = 1] = String(p.opening ?? "1:1").split(":").map(Number);
    const lo = Math.min(x, y) * unit;
    const hi = Math.max(x, y) * unit;
    const special = p.openingPays === "none" || p.openingPays === "custom"; // the first pair is paid differently (or not at all)
    if (lo === hi && !special) s.opened = true;
    else {
      // The opening pair: one leg gives `lo`, the OTHER gives `hi` — whichever leg is the bigger one. Those IDs are used up for good.
      if (Math.min(s.L, s.R) < lo || Math.max(s.L, s.R) < hi) return;
      const small: "L" | "R" = s.L <= s.R ? "L" : "R";
      const big: "L" | "R" = small === "L" ? "R" : "L";
      s[small] = r2(s[small] - lo);
      s[big] = r2(s[big] - hi);
      s.opened = true;
      s.matched += lo;
      s.cycles += 1;
      const openAmt = p.openingPays === "none" ? 0 : p.openingPays === "custom" ? num(p.openingFixed) : fixedMode ? fixed : (lo * pct) / 100;
      if (openAmt > 0) credit(c, comp, a.id, openAmt, { volume: lo, msg: M("note.opening", { a: x, b: y, lo, hi }), sub: "open" });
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
  const consumed = p.capFlush === "flush" ? matched : allowed;
  s.L = r2(s.L - consumed);
  s.R = r2(s.R - consumed);
  const before = s.matched;
  s.matched = r2(s.matched + allowed);
  s.cycles += Math.floor(allowed / unit + 1e-9);
  if (consumed > allowed) s.flushed = r2(s.flushed + 2 * (consumed - allowed));
  credit(c, comp, a.id, amt, { volume: r2(allowed), msg: fixedMode ? M("note.matched_pairs", { vol: r2(allowed), pairs: allowed / unit }) : M("note.matched_pct", { vol: r2(allowed), pct }), sub: `m${before}` });
}

function trinaryMatch(c: Ctx, comp: Component, p: P, a: TNode) {
  const s = st(c, a.id);
  const need = num(p.reqEach);
  if (a.legDirects.L < need || a.legDirects.M < need || a.legDirects.R < need || a.pvCycle < num(p.minPV)) return;
  const matched = Math.min(s.L, s.M, s.R);
  if (matched <= 0) return;
  const pct = num(p.pct);
  const gross = (matched * pct) / 100;
  const rm = room(c, comp, a.id);
  const allowed = gross > rm ? (gross > 0 ? (matched * rm) / gross : 0) : matched;
  const before = s.matched;
  s.L = r2(s.L - allowed); s.M = r2(s.M - allowed); s.R = r2(s.R - allowed);
  s.matched = r2(s.matched + allowed);
  credit(c, comp, a.id, (allowed * pct) / 100, { volume: r2(allowed), msg: M("note.trinary", { vol: r2(allowed), pct }), sub: `m${before}` });
}

register({
  type: "binary",
  label: M("comp.binary"),
  paramDefs: PARAM_DEFS.binary!,
  costWeight: 2200,
  phase: 0,
  evaluate: (c, comp, p, buyer) => legs(c, comp, p, buyer, binaryMatch, false),
  describe: (plan, comp, p) => {
    const carry = p.carry === "none" ? M("desc.carry_none") : p.carry === "limited" ? M("desc.carry_limited", { max: num(p.carryMax) }) : M("desc.carry_all");
    if (p.mode === "money") return sentence(M("desc.binary_money", { ratios: String(p.pairRatios ?? "1:2,1:1"), pay: num(p.fixed) > 0 ? M("desc.pay_money_fixed", { amt: num(p.fixed) }) : M("desc.pay_money_pct", { pct: num(p.payPct) }), carry }), p);
    if (p.mode === "cycle") {
      const [a = 1, b = 2] = String(p.cycleRatio).split(":").map(Number);
      return sentence(M("desc.binary_cycle", { ids: a + b, unit: num(p.pairUnit), a, b, either: a !== b ? M("desc.either", { a: b, b: a }) : "", pay: num(p.fixed) > 0 ? M("desc.pay_cycle_fixed", { amt: num(p.fixed) }) : M("desc.pay_cycle_pct", { pct: num(p.pct) }), carry }), p);
    }
    const pay = p.mode === "fixed" ? M("desc.pay_pair_fixed", { amt: num(p.fixed), unit: num(p.pairUnit) }) : M("desc.pay_pair_pct", { pct: num(p.pct) });
    return sentence(seq(
      M("desc.binary_pairs", { pay }),
      p.opening !== "1:1" ? M("desc.binary_opening", { ratio: String(p.opening) }) : null,
      p.openingPays === "none" ? M("desc.binary_opening_none") : p.openingPays === "custom" ? M("desc.binary_opening_custom", { amt: num(p.openingFixed) }) : null,
      num(p.reqLeft) || num(p.reqRight) ? M("desc.binary_req", { l: num(p.reqLeft), r: num(p.reqRight) }) : null,
      carry,
    ), p);
  },
  example: (plan, comp, p) => {
    const cyc = p.mode === "cycle";
    const [ra = 1, rb = 2] = String(p.cycleRatio ?? "1:2").split(":").map(Number);
    const unit = num(p.pairUnit) || 1;
    const vl = cyc ? (Math.max(ra, rb) + 1) * unit : 2000;
    const vr = cyc ? Math.min(ra, rb) * unit : 1400;
    const solo = { ...comp, params: { ...p, reqLeft: 0, reqRight: 0, minPV: 0 } };
    const r = legsExample(plan, solo, vl, vr);
    return M("ex.legs", { vols: M("ex.vols2", { l: vl, r: vr }), pays: r.paid, carry: r.carry ? M("ex.carries", { c: r.carry }) : M("ex.carries_none") });
  },
  diagram: () => ({ layout: "tree", nodes: [you, { id: "l", label: M("dia.left"), role: "member" }, { id: "r", label: M("dia.right"), role: "member" }], edges: [{ from: "l", to: "you", label: M("dia.pair") }, { from: "r", to: "you", label: M("dia.pair") }] }),
});

register({
  type: "trinary",
  label: M("comp.trinary"),
  paramDefs: PARAM_DEFS.trinary!,
  costWeight: 2600,
  phase: 0,
  evaluate: (c, comp, p, buyer) => legs(c, comp, p, buyer, trinaryMatch, true),
  describe: (plan, comp, p) => sentence(M("desc.trinary", { pct: num(p.pct) }), p),
  example: (plan, comp, p) => {
    const r = legsExample(plan, { ...comp, params: { ...p, reqEach: 0, minPV: 0 } }, 2000, 1400, 1700);
    return M("ex.legs", { vols: M("ex.vols3", { l: 2000, m: 1700, r: 1400 }), pays: r.paid, carry: r.carry ? M("ex.carries", { c: r.carry }) : M("ex.carries_none") });
  },
  diagram: () => ({ layout: "tree", nodes: [you, { id: "l", label: M("dia.left"), role: "member" }, { id: "m", label: M("dia.middle"), role: "member" }, { id: "r", label: M("dia.right"), role: "member" }], edges: [{ from: "l", to: "you" }, { from: "m", to: "you" }, { from: "r", to: "you" }] }),
});
void lst; void chainExample; void pctList;
