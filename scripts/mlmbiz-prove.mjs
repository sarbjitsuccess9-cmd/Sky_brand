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

// ── Reference plan "pack-1-2-then-1-1": ₹2,500 pack · first pair 1:2 (either leg double), then 1:1 · ₹500 a pair · ₹100 direct per ID ·
//    ₹50 spill on a member's own directs after the first two · nothing pays until a pair has been made (then it is all released).
const ref = TEMPLATES.find((t) => t.slug === "pack-1-2-then-1-1").plan;
const x = (id, parent, side, sponsor, name) => ({ id, parentId: parent, sponsorId: sponsor, side, seq: id, pv: 2500, name, offerId: "pack-2500" });
// A recruits B(L), C(R), D(R, under C), E(L, under B), F(R, under C); G is recruited by B (not by A).
const nodes = [x(1, null, null, null, "A"), x(2, 1, "L", 1, "B"), x(3, 1, "R", 1, "C"), x(4, 3, "L", 1, "D"), x(5, 2, "L", 1, "E"), x(6, 3, "R", 1, "F"), x(7, 2, "R", 2, "G")];
const ra = E.simulate(ref, nodes);
const A = ra.members[1];
assert.equal(A.byComp.binary, 1000, "opening pair (B | C+D) ₹500, then the 1:1 pair (E | F) ₹500");
assert.equal(A.byComp.direct, 500, "₹100 for each of the 5 IDs A recruited (B, C released once the pair was made)");
assert.equal(A.byComp.spill, 150, "spill ₹50 only on A's 3rd, 4th and 5th own directs (D, E, F)");
assert.equal(A.held, 0);
console.log("OK  reference plan: A earns 1000 (pairs) + 500 (direct) + 150 (spill) = 1650");
const gp = ra.payouts.filter((p) => p.memberId === 1 && p.released).length;
assert.equal(gp, 2, "B's and C's direct income were held until the opening pair, then released");
console.log("OK  directs earned before the first pair are held and released when it is made");
// The opening pair consumes its 3 IDs: B,C,D are not reused (pair 2 needed new IDs E and F, A's carry is 0 after F).
assert.equal(A.cycles, 2);
assert.equal(A.L + A.R, 2500, "G's volume (recruited by B) waits as carry — the consumed IDs were never reused");
// Someone else's recruit pays A no spill; B (no pair yet) earns nothing and keeps ₹100 held for G.
assert.equal(ra.members[2].total, 0);
assert.equal(ra.members[2].held, 100);
console.log("OK  IDs recruited by others pay no own-directs spill; B earns nothing until B makes a pair (₹100 held)");
// Whichever leg is the double: mirror — B(L), C(L under B), D(R).
const mir = E.simulate(ref, [x(1, null, null, null, "A"), x(2, 1, "L", 1, "B"), x(3, 2, "L", 1, "C"), x(4, 1, "R", 1, "D")]);
assert.equal(mir.members[1].byComp.binary, 500);
assert.equal(mir.members[1].byComp.direct, 300);
assert.equal(mir.members[1].byComp.spill, 50);
console.log("OK  1:2 works when the double is on the left too");

// ── upline_levels: level 1 ₹100 flat, level 2 5%, levels 3+ 2% for ever (sponsor line).
const ul = TEMPLATES.find((t) => t.slug === "upline-levels-flex").plan;
const chain = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, parentId: i ? i : null, sponsorId: i ? i : null, side: null, seq: i + 1, pv: 0, name: "L" + (i + 1) }));
const tr = E.buildTree(ul, chain);
const ev = E.evaluateEvent(ul, tr, {}, { id: "u", memberId: 7, pv: 2500, first: true, kind: "join" });
assert.deepEqual(ev.map((p) => p.amount), [100, 125, 50, 50, 50, 50]);
console.log("OK  upline_levels: ₹100 · 5% · then 2% repeating for every level above (unlimited depth)");

// ── i18n: every message the engine produces has an English dictionary entry and renders without leftovers.
const { en, renderMsg } = await import("../src/features/mlmbiz/engine/messages/en.ts");
const D = await import("../src/features/mlmbiz/engine/describe.ts");
const Bl = await import("../src/features/mlmbiz/engine/bill.ts");
const missing = new Set();
const walk = (m) => { if (!m || typeof m !== "object") return; if (m.k !== "seq" && m.k !== "list" && !(m.k in en)) missing.add(m.k); for (const v of Object.values(m.p ?? {})) walk(v); };
const bad = [];
for (const t of TEMPLATES) {
  const msgs = [...D.describePlanMsgs(t.plan), ...D.exampleForPlanMsgs(t.plan), ...E.validatePlanMsgs(t.plan)];
  const sim = E.simulate(t.plan, [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: i, parentId: i > 1 ? Math.floor(i / 2) : null, sponsorId: i > 1 ? Math.floor(i / 3) || 1 : null, side: i > 1 ? (i % 2 ? "R" : "L") : null, seq: i, pv: t.plan.offers?.[0]?.pv || 1000, repv: 500, name: "M" + i, offerId: t.plan.offers?.[0]?.id })));
  msgs.push(...sim.payouts.map((p) => p.noteMsg), ...sim.warningMsgs);
  for (const l of Bl.quoteBill(t.plan, 1000, ["auto_cycle"]).lines) msgs.push(l.labelMsg, l.detailMsg);
  for (const c of t.plan.components) { const d = D.diagramFor(c, t.plan); for (const n of d?.nodes ?? []) msgs.push(n.label); for (const e of d?.edges ?? []) if (e.label) msgs.push(e.label); }
  for (const m of msgs) { walk(m); const r = renderMsg(m); if (/[{}]/.test(r) || r === m.k) bad.push(`${t.slug}: ${m.k} → ${r}`); }
}
assert.equal([...missing].length, 0, "missing keys: " + [...missing].join(", "));
assert.equal(bad.length, 0, bad.slice(0, 3).join(" | "));
console.log(`OK  i18n: all engine messages for ${TEMPLATES.length} templates have dictionary keys (${Object.keys(en).length} keys)`);

// ── "The first pair pays nothing": opening pair 1:2 only qualifies; ₹500 starts from the second pair (and the opening IDs are never paid again).
{
  const ref = TEMPLATES.find((t) => t.slug === "pack-1-2-then-1-1").plan;
  const mk = (pays) => ({ ...ref, components: ref.components.map((c) => (c.type === "binary" ? { ...c, params: { ...c.params, openingPays: pays } } : c)) });
  // Asha: Bhavna L; Chirag + Dev R  → opening pair (1:2). Then Esha L + Farid R → a 1:1 pair.
  const tree = [n(1, null, null, null, "Asha"), n(2, 1, "L", 1, "Bhavna"), n(3, 1, "R", 1, "Chirag"), n(4, 3, "R", 1, "Dev"), n(5, 2, "L", 1, "Esha"), n(6, 4, "R", 1, "Farid")];
  const same = E.simulate(mk("same"), tree).members[1].byComp.binary ?? 0;
  const none = E.simulate(mk("none"), tree).members[1].byComp.binary ?? 0;
  const custom = E.simulate(mk("custom"), tree.map((x) => x)).members[1].byComp.binary ?? 0;
  assert.equal(same - none, 500, "'nothing' removes exactly the first pair's ₹500");
  assert.ok(none >= 0 && custom >= none, "custom amount sits on top of the later pairs");
  console.log(`OK  first pair pays nothing: all pairs ₹${same} vs first pair free ₹${none} (difference ₹${same - none})`);
}
