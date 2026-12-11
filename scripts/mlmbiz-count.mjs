// Proves member-count legs with the real engine (no database): 1 member = 1 unit, pairs 1:2 (either leg double), ₹300 a pair,
// ₹300 direct per ID. 21 recruits (14 on one leg, 7 on the other) must pay 7 pairs × 300 + 21 × 300 = ₹8,400 in ANY joining order.
// Run: node scripts/mlmbiz-count.mjs
import { register } from "node:module";
import assert from "node:assert/strict";
register("./mlmbiz-ts-hook.mjs", import.meta.url);
const E = await import("../src/features/mlmbiz/engine/evaluate.ts");
const { fitPairs, maxPairs } = await import("../src/features/mlmbiz/engine/plugins/legs.ts");
const { clonePlan, DEFAULT_RULES } = await import("../src/features/mlmbiz/engine/templates.ts");
const { defaultParams } = await import("../src/features/mlmbiz/engine/params.ts");

const comp = (type, params, id = type) => ({ id, type, params: { ...defaultParams(type), ...params } });
const mk = (ratios, fixed = 300) => ({
  components: [comp("binary", { mode: "count", pairRatios: ratios, fixed, reqLeft: 0, reqRight: 0, carry: "forever" }), comp("direct", { pct: 0, fixed: 300, firstOnly: true, requireActive: false })],
  ranks: [], rules: { ...DEFAULT_RULES, activePV: 0, spillEligible: true, repurchaseCounts: false },
  offers: [{ id: "pack", kind: "joining_pack", name: "Joining Pack 2500", price: 2500, pv: 2500, binaryValue: 100, payouts: {} }],
  volume: { basis: "count" },
});

// pure maths
assert.equal(maxPairs(14, 7, [[1, 2]]), 7); assert.equal(maxPairs(7, 14, [[1, 2]]), 7);
assert.equal(maxPairs(3, 3, [[1, 2]]), 2); assert.equal(maxPairs(1, 1, [[1, 2]]), 0);
assert.deepEqual(fitPairs(14, 7, [[1, 2]], 7), { L: 0, R: 0 });
console.log("OK  pair maths: 14 vs 7 → 7 pairs, nothing left");

// "you" at the top, 14 members down the left leg, 7 down the right, everybody recruited by you
const build = (nl, nr, order) => {
  const mem = [];
  let id = 2;
  const leg = (side, count) => { const ids = []; for (let i = 0; i < count; i++) { const myId = id++; const idx = ids.length; const parent = idx === 0 ? 1 : ids[Math.floor((idx - 1) / 2)]; ids.push(myId); mem.push({ id: myId, parentId: parent, sponsorId: 1, side: idx === 0 ? side : idx % 2 ? "L" : "R", seq: myId, pv: 2500, name: "M" + myId, offerId: "pack" }); } };
  leg("L", nl); leg("R", nr);
  const root = { id: 1, parentId: null, sponsorId: null, side: null, seq: 1, pv: 2500, name: "You", offerId: "pack" };
  // keep parents before children, but shuffle which leg fills first
  const sorted = order === "interleave" ? mem.sort((a, b) => (a.id % 2) - (b.id % 2) || a.id - b.id) : order === "reverse" ? mem.sort((a, b) => b.id - a.id) : mem;
  const placed = []; const out = [root];
  const pending = [...sorted];
  while (pending.length) { const i = pending.findIndex((m) => out.some((x) => x.id === m.parentId)); out.push(pending.splice(i, 1)[0]); }
  return out;
};
for (const order of ["natural", "interleave", "reverse"]) for (const [l, r] of [[14, 7], [7, 14]]) {
  const res = E.simulate(mk("1:2"), build(l, r, order));
  const you = res.members[1];
  assert.equal(you.byComp.binary, 2100, `${order} ${l}/${r}: 7 pairs × 300`);
  assert.equal(you.byComp.direct, 6300, "21 directs × 300");
  assert.equal(you.total, 8400);
  assert.equal(you.cycles, 7);
}
console.log("OK  14 left + 7 right (and mirror), any joining order → 7 pairs ₹2,100 + 21 directs ₹6,300 = ₹8,400");

// first pair 1:2, every later pair 1:1
const s = E.simulate(mk("1:2,1:1", 500), build(6, 4, "natural")).members[1];
assert.equal(s.cycles, 1 + 3, "1:2 first (uses 1+2), then 1:1 pairs from what is left (5 vs 3 → 3)");
console.log("OK  '1:2,1:1' schedule: first pair 1:2 then 1:1 →", s.cycles, "pairs, carry L", s.L, "R", s.R);
