// Scale check for the MLM Business Builder engine: builds a synthetic programme of N members (default 50,000) in one go, then times the
// real code paths — placing new members, paying orders (one order touches only the buyer's ancestors), replaying an order (idempotency)
// and closing a cycle — and finally cleans everything up.
//   node --env-file-if-exists=.env.local scripts/mlmbiz-scale.mjs [--members=50000] [--events=3000] [--joins=500]
import { register } from "node:module";
import mysql from "mysql2/promise";

register("./mlmbiz-ts-hook.mjs", import.meta.url);
const P = await import("../src/features/mlmbiz/engine/persist.ts");
const { TEMPLATES } = await import("../src/features/mlmbiz/engine/templates.ts");

const arg = (n, d) => Number(process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d);
const N = arg("members", 50000), EVENTS = arg("events", 3000), JOINS = arg("joins", 500);
const conn = await mysql.createConnection({ host: process.env.DB_HOST ?? "127.0.0.1", port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER ?? "root", password: process.env.DB_PASSWORD ?? "", database: process.env.DB_NAME ?? "skybrand", charset: "utf8mb4", dateStrings: true, decimalNumbers: true });
const q = { q: async (s, p = []) => (await conn.query(s, p))[0], x: async (s, p = []) => { const r = (await conn.query(s, p))[0]; return { insertId: r.insertId, affectedRows: r.affectedRows }; } };
const t0 = () => performance.now();
const ms = (t) => Math.round(performance.now() - t);
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((a.length * p) / 100))];
const tx = async (fn) => { await conn.beginTransaction(); try { const r = await fn(q); await conn.commit(); return r; } catch (e) { await conn.rollback(); throw e; } };

const tpl = TEMPLATES.find((t) => t.slug === "cycle-binary-spill-ranks");
const slug = `scale-${Date.now().toString(36)}`;
const prog = (await q.x("INSERT INTO mlmbiz_programs (eb_vendor_id, slug, name, status, plan_json, cycle_started_at, member_capacity) VALUES (0, ?, 'Scale test', 'live', ?, NOW(), ?)", [slug, JSON.stringify(tpl.plan), N + 10000])).insertId;
let result = {};
try {
  // 1. Build the tree in memory (balanced binary placement, random earlier sponsor) and bulk insert.
  let t = t0();
  const root = await P.ensureRoot(q, prog, { name: "Brand", email: "b@scale.test" });
  const base = (await q.q("SELECT COALESCE(MAX(id), 0) + 1000 AS b FROM mlmbiz_members"))[0].b;
  const id = (i) => (i === 0 ? root : base + i); // i = 0 root, 1..N members
  const parent = (i) => (i <= 2 ? 0 : Math.floor((i + 1) / 2) - 0); // heap on 0..N: node i's parent
  const par = new Int32Array(N + 1), side = new Uint8Array(N + 1), spon = new Int32Array(N + 1), kids = new Uint8Array(N + 1), legL = new Int32Array(N + 1), legR = new Int32Array(N + 1);
  for (let i = 1; i <= N; i++) { par[i] = Math.floor((i - 1) / 2); side[i] = i % 2 ? 1 : 2; spon[i] = i === 1 ? 0 : Math.floor(Math.random() * i); kids[par[i]]++; }
  for (let i = N; i >= 1; i--) { const p = par[i]; if (side[i] === 1) legL[p] += 1 + legL[i] + legR[i]; else legR[p] += 1 + legL[i] + legR[i]; }
  const directs = new Int32Array(N + 1), dl = new Int32Array(N + 1), dr = new Int32Array(N + 1), didx = new Int32Array(N + 1);
  for (let i = 1; i <= N; i++) { const s = spon[i]; didx[i] = ++directs[s]; let c = i; while (c !== 0 && par[c] !== s) c = par[c]; if (c !== 0 && par[c] === s) (side[c] === 1 ? dl : dr)[s]++; else if (c === 0 && s === 0) { /* direct child of root */ } }
  // root counters
  await q.x("UPDATE mlmbiz_members SET child_count = ?, legs_l = ?, legs_r = ?, directs = ?, directs_l = ?, directs_r = ? WHERE id = ?", [kids[0], legL[0], legR[0], directs[0], dl[0], dr[0], root]);
  const batch = async (table, cols, rows) => { for (let k = 0; k < rows.length; k += 4000) await conn.query(`INSERT INTO ${table} (${cols}) VALUES ?`, [rows.slice(k, k + 4000)]); };
  const mrows = [];
  for (let i = 1; i <= N; i++) mrows.push([id(i), prog, "S" + i.toString(36).toUpperCase().padStart(6, "0"), `m${i}@scale.test`, `Member ${i}`, id(spon[i]), id(par[i]), side[i] === 1 ? "L" : "R", i, "active", 0, kids[i], legL[i], legR[i], directs[i], dl[i], dr[i], didx[i]]);
  await batch("mlmbiz_members", "id, program_id, code, email, name, sponsor_id, parent_id, side, seq, status, activated, child_count, legs_l, legs_r, directs, directs_l, directs_r, direct_idx", mrows);
  const crows = [];
  for (let i = 1; i <= N; i++) {
    crows.push([id(i), id(i), 0, null]);
    let c = i, d = 1;
    while (true) { const p = par[c]; crows.push([id(p), id(i), d, side[c] === 1 ? "L" : "R"]); if (p === 0) break; c = p; d++; }
    if (crows.length > 200000) { await batch("mlmbiz_closure", "ancestor_id, descendant_id, depth, leg", crows.splice(0)); }
  }
  await batch("mlmbiz_closure", "ancestor_id, descendant_id, depth, leg", crows);
  await batch("mlmbiz_volume", "member_id, program_id", mrows.map((r) => [r[0], prog]));
  await batch("mlmbiz_wallets", "member_id, program_id", mrows.map((r) => [r[0], prog]));
  result.build_ms = ms(t);
  result.closure_rows = (await q.q("SELECT COUNT(*) n FROM mlmbiz_closure c JOIN mlmbiz_members m ON m.id = c.descendant_id WHERE m.program_id = ?", [prog]))[0].n;

  // 2. Pay joining orders for random members (each touches only that member's ancestors).
  const order = async (mid) => (await q.x("INSERT INTO mlmbiz_orders (program_id, member_id, code, items, amount, pv, payment_status, paid_at, offer_code, kind) VALUES (?, ?, ?, '[]', 2500, 2500, 'paid', NOW(), 'pack-2500', 'join')", [prog, mid, `SC${prog}-${mid}-${Math.random().toString(36).slice(2, 6)}`])).insertId;
  const picks = Array.from({ length: EVENTS }, () => id(1 + Math.floor(Math.random() * N)));
  const times = [];
  const ids = [];
  t = t0();
  for (const mid of picks) { const oid = await order(mid); ids.push(oid); const s = t0(); await tx((qq) => P.processOrder(qq, oid)); times.push(performance.now() - s); }
  result.events = { n: EVENTS, total_ms: ms(t), avg_ms: Math.round((ms(t) / EVENTS) * 10) / 10, p50_ms: Math.round(pct(times, 50)), p95_ms: Math.round(pct(times, 95)), max_ms: Math.round(Math.max(...times)) };
  // 3. Idempotency: replay 200 orders — nothing may change.
  const sum = async () => (await q.q("SELECT COALESCE(SUM(amount),0) a, COUNT(*) n FROM mlmbiz_ledger WHERE program_id = ?", [prog]))[0];
  const before = await sum();
  for (const oid of ids.slice(0, 200)) await tx((qq) => P.processOrder(qq, oid));
  const after = await sum();
  result.replay = { ledger_before: before, ledger_after: after, unchanged: before.a === after.a && before.n === after.n };
  const w = (await q.q("SELECT COALESCE(SUM(balance),0) b, COALESCE(SUM(total_earned),0) e FROM mlmbiz_wallets WHERE program_id = ?", [prog]))[0];
  const l = (await q.q("SELECT COALESCE(SUM(IF(kind NOT IN ('withdrawal','withdrawal_refund','wallet_spend','flush','admin_charge','tds') AND amount > 0, amount, 0)),0) e FROM mlmbiz_ledger WHERE program_id = ?", [prog]))[0];
  result.wallet_matches_ledger = Math.abs(w.e - l.e) < 0.01;
  result.earned_total = l.e;
  // 4. Real placements at full size.
  const jt = [];
  for (let k = 0; k < JOINS; k++) {
    const sp = id(1 + Math.floor(Math.random() * N));
    const s = t0();
    await tx(async (qq) => { const m = await P.createMember(qq, { programId: prog, name: `Joiner ${k}`, email: `j${k}@scale.test`, sponsorId: sp, preferredSide: k % 2 ? "L" : "R" }); const r = await P.placeMember(qq, prog, m); if (!r.ok) throw new Error(r.error); });
    jt.push(performance.now() - s);
  }
  result.joins = { n: JOINS, avg_ms: Math.round(jt.reduce((a, b) => a + b, 0) / JOINS), p50_ms: Math.round(pct(jt, 50)), p95_ms: Math.round(pct(jt, 95)) };
  // 5. Cycle close over everyone.
  t = t0();
  const cc = await tx((qq) => P.closeCycleRun(qq, prog, "scale"));
  result.cycle_close = { ms: ms(t), message: cc.message };
} finally {
  const t = t0();
  await q.x("DELETE c FROM mlmbiz_closure c JOIN mlmbiz_members m ON m.id = c.descendant_id WHERE m.program_id = ?", [prog]);
  for (const tb of ["mlmbiz_ledger", "mlmbiz_wallets", "mlmbiz_volume", "mlmbiz_orders", "mlmbiz_cycles", "mlmbiz_members"]) await q.x(`DELETE FROM ${tb} WHERE program_id = ?`, [prog]);
  await q.x("DELETE FROM mlmbiz_programs WHERE id = ?", [prog]);
  result.cleanup_ms = ms(t);
  console.log(JSON.stringify({ members: N, ...result }, null, 2));
  await conn.end();
}
