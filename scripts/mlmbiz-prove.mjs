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

// ══ Owner example: money legs by product ═════════════════════════════════════════════════════════════════════════════
// product 1: price 2,800 · binary 500 · direct 100 · spill 100      product 2: price 4,800 · binary 800 · direct 200 · spill 200
// Earner E recruits L1 (p1, left), L2 (p1, left), R1 (p2, right). R1 recruits R2 (p2) and R3 (p1) on the right.
// Left fund = 2×500 = 1,000 · right fund = 800+800+500 = 2,100. The owner expects wallet 100 (spill) + 300 (direct) + 1,000 (binary) = 1,400 and right carry 1,600.
const { newMState } = E;
const money = TEMPLATES.find((t) => t.slug === "sky-products-money-legs").plan;
const mp = (plan, opts = {}) => ({ ...plan, components: plan.components.map((c) => (c.type === "binary" ? { ...c, params: { ...c.params, ...opts } } : c)) });
const mkNode = (id, parent, side, sponsor, name, offerId) => ({ id, parentId: parent, sponsorId: sponsor, side, seq: id, pv: 0, name, offerId });
function runMoney(plan, r1Offer, label, { batch = false } = {}) {
  const nodes = [mkNode(1, null, null, null, "E", "p1"), mkNode(2, 1, "L", 1, "L1", "p1"), mkNode(3, 2, "L", 1, "L2", "p1"), mkNode(4, 1, "R", 1, "R1", r1Offer), mkNode(5, 4, "L", 4, "R2", "p2"), mkNode(6, 4, "R", 4, "R3", r1Offer === "p2" ? "p1" : "p2")];
  const tree = E.buildTree(plan, nodes);
  const state = {};
  const order = [2, 3, 4, 5, 6];
  const rows = [];
  let total = { binary: 0, direct: 0, spill: 0 };
  console.log(`\n── ${label}`);
  if (batch) { state[1] = { ...newMState(), L: 1000, R: 2100 - (nodes[5].offerId === "p1" ? 500 : 800), tL: 1000, tR: 1600 }; console.log("    (all earlier money is already in the legs: L 1,000 · R " + state[1].R.toLocaleString("en-IN") + ")"); }
  for (const id of batch ? [6] : order) {
    const n = nodes.find((x) => x.id === id);
    const off = plan.offers.find((o) => o.id === n.offerId);
    const out = E.evaluateEvent(plan, tree, state, { id: `e${id}`, memberId: id, pv: off.pv, amount: off.price, first: true, kind: "join", offerId: n.offerId });
    const s = state[1] ?? newMState();
    const mine = out.filter((p) => p.memberId === 1);
    for (const p of mine) total[p.component] = (total[p.component] ?? 0) + p.amount;
    console.log(`    ${n.name.padEnd(3)} buys ${off.name} (binary ${off.binaryValue}) → legs L ${s.L} | R ${s.R}` + (mine.length ? "  ⇒ " + mine.map((p) => `${p.component} ₹${p.amount}${p.released ? " (released)" : ""} [${p.note.replace(/\(released\)/, "").trim()}]`).join("; ") : "  ⇒ nothing yet") + (s.held?.length ? `   (held: ₹${s.held.reduce((t, h) => t + h.amount, 0)})` : ""));
    rows.push(...mine);
  }
  const s = state[1];
  const sum = total.binary + total.direct + total.spill;
  console.log(`    RESULT  binary ₹${total.binary} + direct ₹${total.direct} + spill ₹${total.spill} = ₹${sum}   | carry L ${s.L} · R ${s.R}`);
  return { total, sum, s };
}
const asStated = runMoney(money, "p2", "A. As stated (R1 = product 2), stronger leg is the double, evaluated as money arrives");
assert.equal(asStated.total.binary, 1000);
assert.equal(asStated.total.direct, 400);
assert.equal(asStated.total.spill, 200);
assert.equal(asStated.s.R, 100);
const r1p1 = runMoney(money, "p1", "B. Same order, but the right direct R1 bought product 1 (R2 and R3 = product 2)");
assert.equal(r1p1.total.direct, 300); assert.equal(r1p1.total.spill, 100); assert.equal(r1p1.total.binary, 500); assert.equal(r1p1.s.R, 1600);
const r1p1large = runMoney(mp(money, { payOn: "large" }), "p1", "C. B, and a pair pays on the money of the LARGE side of its ratio (the 2 of 1:2) instead of the small side");
assert.equal(r1p1large.total.binary, 1000); assert.equal(r1p1large.sum, 1400); assert.equal(r1p1large.s.R, 1600);
console.log(`
  Owner expects: spill 100 + direct 300 + binary 1,000 = 1,400, right carry 1,600.
  A. As stated (R1 = product 2): binary 1,000 ✓ · direct 400 (3 directs: 100+100+200; expected 300) · spill 200 (3rd direct is a product-2 ID; expected 100) · carry R 100 (expected 1,600).
  B. Only ONE change to the data — the right direct R1 bought product 1 — gives direct 300 ✓, spill 100 ✓, carry R 1,600 ✓ … and binary 500 (expected 1,000):
     the first pair fires when R1 arrives (left 1,000 is the double of right 500): it takes L 1,000 + R 500 and pays on the SMALL side (500).
  C. Paying that first pair on the LARGE side (the "2" of 1:2 = 1,000) makes every number match: 1,000 + 300 + 100 = 1,400 and carry R 1,600.
  So the owner's figures are reproduced by: (1) the right direct bought product 1, and (2) the 1:2 pair paying on the double leg's money. Binary param: payOn = "small" (default) | "large".
  Please confirm both points; if (1) is wrong the totals differ by +100 direct and +100 spill (A/B above).`);

// ══ SkyPlan v1 files ═════════════════════════════════════════════════════════════════════════════════════════════════
const PF = await import("../src/features/mlmbiz/engine/planfile/index.ts");
const X = await import("../src/features/mlmbiz/engine/expr.ts");
const asText = JSON.stringify(PF.SKYPLAN_TEMPLATE);
const trParsed = PF.parsePlanFile(asText);
assert.ok(trParsed.ok, "the annotated template parses: " + (trParsed.ok ? "" : trParsed.issues.map((i) => `${i.path}: ${i.text}`).join(" | ")));
console.log("OK  skyplan: the annotated template file parses (all _help comments ignored)");
const parsed = Object.fromEntries(PF.SKYPLAN_EXAMPLES.map((e) => { const r = PF.parsePlanFile(JSON.stringify(e.file)); assert.ok(r.ok, `${e.id}: ` + (r.ok ? "" : r.issues.map((i) => `${i.path}: ${i.text}`).join(" | "))); return [e.id, r.plan]; }));
console.log(`OK  skyplan: ${PF.SKYPLAN_EXAMPLES.length} example files parse and validate`);

// Round trip: fromPlan(toPlan(x)) — every shipped template and every example comes back identical.
const same = (p) => JSON.stringify(PF.toPlan(PF.fromPlan(p)), Object.keys(JSON.parse(JSON.stringify(p))).length ? undefined : undefined);
const norm = (o) => JSON.parse(JSON.stringify(o));
const rtBad = [];
for (const [name, p] of [...TEMPLATES.map((t) => [t.slug, t.plan]), ...Object.entries(parsed)]) {
  try { assert.deepStrictEqual(norm(PF.toPlan(PF.fromPlan(p))), norm(p)); } catch (e) { rtBad.push(name + ": " + String(e.message).split("\n").slice(0, 12).join(" ").slice(0, 300)); }
  const again = PF.parsePlanFile(JSON.stringify(PF.fromPlan(p)));
  if (!again.ok) rtBad.push(name + " (re-parse): " + again.issues.map((i) => `${i.path}: ${i.text}`).join(" | "));
}
assert.equal(rtBad.length, 0, rtBad.join("\n"));
console.log(`OK  skyplan: fromPlan → toPlan round-trips all ${TEMPLATES.length} templates and ${PF.SKYPLAN_EXAMPLES.length} examples (and the written file re-parses)`);

// The owner's example written as RULES in a file gives the same money as the built-in components.
const viaRules = runMoney(parsed["binary-money-1-2-then-1-1"], "p2", "D. The same example described entirely in a SkyPlan file (rules + volume)");
assert.deepEqual(viaRules.total, asStated.total);
assert.equal(viaRules.s.R, asStated.s.R);
console.log("OK  skyplan: file rules (direct table, spill gated by pair_made, nth direct) = components → ₹1000 / ₹400 / ₹200, carry R 100");

// Errors: exact path + plain-language fix.
const badFile = (obj) => { const r = PF.parsePlanFile(typeof obj === "string" ? obj : JSON.stringify(obj)); assert.ok(!r.ok); return r.issues; };
let is = badFile('{"skyplan": 1,, }');
assert.equal(is[0].code, "json"); assert.match(is[0].fixText, /comma|quote|bracket/);
is = badFile({ skyplan: 1, volumn: { basis: "pv" } });
assert.equal(is[0].path, "volumn"); assert.match(is[0].fixText, /volume/);
is = badFile({ skyplan: 1, structure: { legs: "two" } });
assert.equal(is[0].path.startsWith("structure.legs"), true);
is = badFile({ skyplan: 1, rules: [{ id: "a", on: "joinn", who: "sponsor", amount: { fixed: 1 } }] });
assert.equal(is[0].path, "rules[0].on"); assert.match(is[0].fixText, /join/);
is = badFile({ skyplan: 1, rules: [{ id: "a", on: "join", who: "sponsor", amount: { fixed: 1, pct: 5 } }] });
assert.equal(is[0].path, "rules[0].amount"); assert.equal(is[0].code, "amount");
is = badFile({ skyplan: 1, rules: [{ id: "a", on: "join", who: "sponsor", amount: { fixed: 1 }, if: "member.directz > 2" }] });
assert.equal(is[0].path, "rules[0].if"); assert.match(is[0].fixText + is[0].text, /member.directs|Unknown variable/);
is = badFile({ skyplan: 1, rules: [{ id: "a", on: "join", who: "sponsor", amount: { fixed: 1 } }, { id: "a", on: "join", who: "self", amount: { fixed: 1 } }] });
assert.equal(is[0].code, "dup");
console.log("OK  skyplan: errors name the exact path and a plain fix (bad JSON, typo, wrong type, bad enum, two amounts, unknown variable, duplicate id)");

// Safe expressions.
const ctx = (m) => (n) => m[n];
const xe = (src, vars = {}) => X.evalExpr(X.compileExpr(src), ctx(vars));
assert.equal(xe("min(order.price * 5 / 100, 200) + 10", { "order.price": 2800 }), 150);
assert.equal(xe("member.directs >= 3 and not (order.kind == 'renewal')", { "member.directs": 3, "order.kind": "join" }), true);
assert.equal(xe("product.id in ['p1','p3']", { "product.id": "p3" }), true);
assert.equal(xe("if(member.pairs > 0, floor(order.bv / 3), 0)", { "member.pairs": 1, "order.bv": 800 }), 266);
for (const evil of ["constructor", "process.exit(1)", "order.price.constructor", "__proto__", "x".repeat(401), "(".repeat(60) + "1" + ")".repeat(60), "1+".repeat(200) + "1"]) assert.ok(X.checkExpr(evil), "rejected: " + evil.slice(0, 20));
console.log("OK  expressions: arithmetic, logic, lists, functions work; identifiers outside the documented variables, huge or deeply nested input are rejected (no eval)");

// Files that describe other plan shapes actually run.
const line = parsed["single-leg-line"];
const lnodes = Array.from({ length: 13 }, (_, i) => ({ id: i + 1, parentId: i ? i : null, sponsorId: i ? i : null, side: null, seq: i + 1, pv: 1500, name: "M" + (i + 1), offerId: "pack" }));
const lsim = E.simulate(line, lnodes);
assert.equal(lsim.members[1].total, 10 * 15, "member 1 earns 1% of ₹1,500 from each of the next 10 joiners only");
const pool = E.simulate(parsed["nodeless-pool"], [1, 2, 3, 4, 5, 6].map((i) => ({ id: i, parentId: i > 1 ? 1 : null, sponsorId: i > 1 ? 1 : null, side: null, seq: i, pv: 3000, name: "M" + i, offerId: "product" })));
assert.ok(pool.payouts.some((p) => p.kind === "pool") && pool.payouts.some((p) => p.component === "welcome"));
const mx = E.simulate(parsed["forced-matrix-3x3"], [1, 2, 3, 4, 5].map((i) => ({ id: i, parentId: i > 1 ? Math.floor((i + 1) / 3) || 1 : null, sponsorId: i > 1 ? 1 : null, side: null, seq: i, pv: 1500, name: "M" + i, offerId: "join" })));
assert.ok(mx.payouts.some((p) => p.kind === "matrix"));
console.log("OK  examples run: single-leg line, nodeless pool, forced matrix (each pays through the plugin registry)");

// Messages for every new sentence.
const miss2 = new Set();
const walk2 = (m) => { if (!m || typeof m !== "object") return; if (m.k !== "seq" && m.k !== "list" && !(m.k in en)) miss2.add(m.k); for (const v of Object.values(m.p ?? {})) walk2(v); };
for (const p of Object.values(parsed)) { for (const m of [...D.describePlanMsgs(p), ...D.exampleForPlanMsgs(p), ...E.validatePlanMsgs(p)]) { walk2(m); assert.ok(!/[{}]/.test(renderMsg(m)), "unresolved placeholder in " + m.k); } for (const pay of E.simulate(p, [1, 2, 3].map((i) => ({ id: i, parentId: i > 1 ? i - 1 : null, sponsorId: i > 1 ? i - 1 : null, side: i > 1 ? "L" : null, seq: i, pv: 1000, name: "M" + i, offerId: p.offers?.[0]?.id }))).payouts) walk2(pay.noteMsg); }
for (const i of [...badFile({ skyplan: 1, volumn: 1 }), ...badFile({ skyplan: 1, rules: [{ id: "a", on: "join", who: "sponsor", amount: { fixed: 1 }, if: "foo" }] })]) { walk2(i.message); walk2(i.fix); }
assert.equal([...miss2].length, 0, "missing keys: " + [...miss2].join(", "));
console.log(`OK  i18n: all SkyPlan messages, validation errors and rule notes have dictionary keys (${Object.keys(en).length} keys)`);
