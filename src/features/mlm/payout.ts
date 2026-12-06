// Sky MLM payout math — ONE place, pure (no imports), used by the live engine (engine.ts), the plan card and the proof script.
// Same rules as the mlmbiz template "sky-products-money-legs". Docs: docs/modules/mlm.md
//
//  • Legs count MONEY: every product has a binary value that is added to the leg of every upline above the buyer.
//  • FIRST pair is 1:2 (or 2:1) by money — it forms the moment one leg holds at least twice the other: the smaller leg's money is
//    paid (or, with plan.pay_on = "large", the bigger leg's money), the bigger leg gives up double. After that every pair is 1:1 by money; leftovers carry, no limit.
//  • DIRECT income: the bought product's direct amount, to the member who recruited the buyer (placement is irrelevant).
//  • SPILL income: the product's spill amount, to the recruiter, for recruits AFTER their first two directs — and only once the
//    recruiter's first pair exists. People recruited by someone else pay no spill. No bonus for the first two other than direct.
export type LegState = { left: number; right: number; firstPair: boolean };
export type Product = { name: string; price: number; binary: number; direct: number; spill: number };

export const r2 = (n: number) => Math.round(n * 100) / 100;

/** "1:2" → 2 (how many times bigger the bigger leg must be for the first pair). Anything odd falls back to 2. */
export function firstPairFactor(ratio: string | null | undefined): number {
  const m = String(ratio ?? "1:2").match(/^\s*1\s*:\s*(\d+(?:\.\d+)?)\s*$/);
  const f = m ? Number(m[1]) : 2;
  return f >= 1 ? f : 2;
}

/** Add `bv` to one leg and settle. Returns the new state and the pair income this step earned. */
export type PayOn = "small" | "large";
export function stepLegs(s: LegState, leg: "L" | "R", bv: number, factor = 2, payOn: PayOn = "small"): { state: LegState; pair: number; formedFirst: boolean } {
  let left = r2(s.left + (leg === "L" ? bv : 0));
  let right = r2(s.right + (leg === "R" ? bv : 0));
  let firstPair = s.firstPair;
  let pair = 0;
  let formedFirst = false;
  if (!firstPair) {
    const small = Math.min(left, right);
    const big = Math.max(left, right);
    if (small > 0 && big >= small * factor) {
      pair += payOn === "large" ? small * factor : small; // the first pair pays on the small leg's money (default) or on the big leg's
      if (left <= right) (left = 0), (right = r2(right - small * factor));
      else (right = 0), (left = r2(left - small * factor));
      firstPair = true;
      formedFirst = true;
    }
  }
  if (firstPair) {
    const m = Math.min(left, right);
    if (m > 0) {
      pair += m;
      left = r2(left - m);
      right = r2(right - m);
    }
  }
  return { state: { left, right, firstPair }, pair: r2(pair), formedFirst };
}

/** Is the recruiter's `rank`-th direct (1-based, by joining order) one that pays spill? */
export const paysSpill = (rank: number, afterDirects = 2) => rank > afterDirects;

/* ── Pure simulator (plan card example, proof script, admin preview) ───────────────────────────────────────────── */
export type SimMember = { id: string; product: Product; sponsor: string | null; parent: string | null; side: "L" | "R" | null };
export type SimResult = Record<string, { pair: number; direct: number; spill: number; total: number; legs: LegState }>;

/** Members are given in joining order (each one buys its product when it joins). */
export function simulate(members: SimMember[], opts: { factor?: number; spillAfter?: number; payOn?: PayOn } = {}): SimResult {
  const factor = opts.factor ?? 2;
  const after = opts.spillAfter ?? 2;
  const byId = new Map(members.map((m) => [m.id, m]));
  const out: SimResult = {};
  const st = (id: string) => (out[id] ??= { pair: 0, direct: 0, spill: 0, total: 0, legs: { left: 0, right: 0, firstPair: false } });
  const directs = new Map<string, string[]>(); // recruiter → recruits in joining order
  const spillPaid = new Set<string>();
  const settleSpill = (earner: string) => {
    if (!st(earner).legs.firstPair) return;
    (directs.get(earner) ?? []).forEach((rid, i) => {
      if (!paysSpill(i + 1, after) || spillPaid.has(`${earner}>${rid}`)) return;
      spillPaid.add(`${earner}>${rid}`);
      out[earner]!.spill += byId.get(rid)!.product.spill;
    });
  };
  for (const m of members) {
    st(m.id);
    if (m.sponsor) {
      directs.set(m.sponsor, [...(directs.get(m.sponsor) ?? []), m.id]);
      st(m.sponsor).direct += m.product.direct;
    }
    const formed: string[] = [];
    let child = m;
    for (let up = child.parent ? byId.get(child.parent) : undefined; up; child = up, up = up.parent ? byId.get(up.parent) : undefined) {
      const r = stepLegs(st(up.id).legs, child.side as "L" | "R", m.product.binary, factor, opts.payOn ?? "small");
      out[up.id]!.legs = r.state;
      out[up.id]!.pair += r.pair;
      if (r.formedFirst) formed.push(up.id);
    }
    for (const id of new Set([...(m.sponsor ? [m.sponsor] : []), ...formed])) settleSpill(id);
  }
  for (const v of Object.values(out)) (v.pair = r2(v.pair)), (v.total = r2(v.pair + v.direct + v.spill));
  return out;
}

/* ── The owner's worked example ────────────────────────────────────────────────────────────────────────────────── */
export const EXAMPLE_P1: Product = { name: "Product 1", price: 2800, binary: 500, direct: 100, spill: 100 };
export const EXAMPLE_P2: Product = { name: "Product 2", price: 4800, binary: 800, direct: 200, spill: 200 };

/** You (E) recruit A and B (Product 1, left), then C (Product 2, right). Others then build under them: D (Product 2) and F (Product 1) on the right. */
export function workedExample(p1 = EXAMPLE_P1, p2 = EXAMPLE_P2, factor = 2, spillAfter = 2, payOn: PayOn = "small") {
  const members: SimMember[] = [
    { id: "E", product: p1, sponsor: null, parent: null, side: null },
    { id: "A", product: p1, sponsor: "E", parent: "E", side: "L" },
    { id: "B", product: p1, sponsor: "E", parent: "A", side: "L" },
    { id: "C", product: p2, sponsor: "E", parent: "E", side: "R" },
    { id: "D", product: p2, sponsor: "A", parent: "C", side: "R" },
    { id: "F", product: p1, sponsor: "A", parent: "D", side: "R" },
  ];
  const r = simulate(members, { factor, spillAfter, payOn }).E!;
  return {
    left: r2(2 * p1.binary),
    right: r2(2 * p2.binary + p1.binary),
    result: r,
    directIds: [p1, p1, p2],
  };
}
