// Proves the "Cycle binary + spill + ranks" plan with the real engine (no database):
// ID = ₹2,500 PV · a cycle of 3 IDs (1:2 or 2:1, either leg bigger) pays ₹500 · spill ₹100 per spill ID once 1 left + 1 right joined ·
// carry for ever · ₹80,000 a week cap · Silver at 3 cycles, Gold at 6, Diamond at 12.   Run: node scripts/mlmbiz-prove.mjs
import { register } from "node:module";
import assert from "node:assert/strict";
register("./mlmbiz-ts-hook.mjs", import.meta.url);
const E = await import("../src/features/mlmbiz/engine/evaluate.ts");
const { TEMPLATES } = await import("../src/features/mlmbiz/engine/templates.ts");
const plan = TEMPLATES.find((t) => t.slug === "cycle-binary-spill-ranks").plan;
const n = (id, parent, side, sponsor, name) => ({ id, parentId: parent, sponsorId: sponsor, side, seq: id, pv: 2500, name, offerId: "pack-2500" });

// Asha recruits Bhavna (L) and Chirag (R); Bhavna recruits Dev and Esha under herself (spill IDs for Asha).
const r = E.simulate(plan, [n(1, null, null, null, "Asha"), n(2, 1, "L", 1, "Bhavna"), n(3, 1, "R", 1, "Chirag"), n(4, 2, "L", 2, "Dev"), n(5, 2, "R", 2, "Esha")]);
const a = r.members[1];
assert.equal(a.byComp.binary, 500, "one 3-ID cycle pays ₹500");
assert.equal(a.byComp.spill, 200, "two spill IDs pay ₹100 each (1 left + 1 right were already in)");
assert.equal(a.cycles, 1);
assert.equal(a.L, 2500, "the leftover left ID carries");
console.log("OK  cycle ₹500 + 2 spill IDs ₹200 = ₹700, carry left 2,500 PV");

// Either leg may be the bigger one: mirror the tree.
const m = E.simulate(plan, [n(1, null, null, null, "Asha"), n(2, 1, "R", 1, "B"), n(3, 1, "L", 1, "C"), n(4, 2, "L", 2, "D"), n(5, 2, "R", 2, "E")]);
assert.equal(m.members[1].byComp.binary, 500);
console.log("OK  2:1 works the same (right leg bigger)");

const heap = (N) => { const o = [n(1, null, null, null, "Asha")]; for (let i = 2; i <= N; i++) { const p = Math.floor(i / 2); o.push(n(i, p, i % 2 ? "R" : "L", p, "M" + i)); } return o; };
const rank = (N) => E.simulate(plan, heap(N)).members[1];
const at = (cycles) => [8, 16, 40, 90, 200, 400].map((N) => rank(N)).find((x) => x.cycles >= cycles);
assert.equal(rank(8).rankNo, 0); // < 3 cycles
const s = [rank(16), rank(40), rank(90)];
console.log("    cycles / rank:", s.map((x) => `${x.cycles}→${["Member", "Silver", "Gold", "Diamond"][x.rankNo]}`).join("  "));
assert.deepEqual(s.map((x) => x.rankNo), [1, 2, 3]);
console.log("OK  Silver ≥ 3 cycles, Gold ≥ 6, Diamond ≥ 12");

const big = E.simulate(plan, heap(3000));
assert.equal(big.members[1].total, 80000);
assert.ok(Math.max(...Object.values(big.members).map((x) => x.total)) <= 80000);
console.log("OK  weekly cap: the biggest earner in a 3,000-ID team is held at ₹80,000");
void at;
