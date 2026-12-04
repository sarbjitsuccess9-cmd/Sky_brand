// Database side of the plan engine. Takes a tiny query interface (Q) so the same code runs inside Next.js server actions
// (via src/lib/db.ts transactions) and in scripts/mlmbiz-cycle.mjs (plain mysql2). Always call inside ONE transaction.
// Money safety: every ledger row has a UNIQUE idem_key; an order is applied once (commission_run_at, program row locked).
import { buildTree, closeCycle, evaluateEvent, matrixWidth, newMState, r2, structureOf } from "./evaluate";
import type { MState, Payout, Plan, Side, SimNode, State } from "./types";

export type Q = {
  q: <T>(sql: string, params?: unknown[]) => Promise<T[]>;
  x: (sql: string, params?: unknown[]) => Promise<{ insertId: number; affectedRows: number }>;
};

export type ProgramRow = { id: number; eb_vendor_id: number; slug: string; status: string; plan_json: string | null; pv_ratio: number; cycle_key: string | null; cycle_started_at: string | null; created_at: string };
const num = (v: unknown) => Number(v ?? 0) || 0;

export const parsePlan = (json: string | null | undefined): Plan | null => {
  try {
    const p = JSON.parse(String(json));
    if (!p || !Array.isArray(p.components)) return null;
    return { components: p.components, ranks: Array.isArray(p.ranks) ? p.ranks : [], rules: { spillEligible: true, activePV: 500, placement: "auto", cycle: "monthly", repurchaseCounts: true, ...(p.rules ?? {}) } };
  } catch {
    return null;
  }
};

export function cycleKeyNow(cycle: Plan["rules"]["cycle"], d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (cycle === "daily") return day;
  if (cycle === "monthly") return day.slice(0, 7);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const w = Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${p(w)}`;
}

// ── ledger ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOVES = new Set(["withdrawal", "withdrawal_refund", "wallet_spend", "flush"]);
export type Posting = { programId: number; memberId: number; kind: string; component?: string | null; amount: number; volume?: number | null; orderId?: number | null; sourceId?: number | null; key: string; note?: string | null; by?: number | null };

/** Writes one ledger row and moves the wallet, exactly once per key. Returns false when the key already existed. */
export async function post(q: Q, e: Posting): Promise<boolean> {
  const r = await q.x(
    "INSERT IGNORE INTO mlmbiz_ledger (program_id, member_id, kind, component, amount, volume, order_id, source_member_id, idem_key, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [e.programId, e.memberId, e.kind, e.component ?? null, e.amount, e.volume ?? null, e.orderId ?? null, e.sourceId ?? null, e.key, (e.note ?? "").slice(0, 250) || null, e.by ?? null],
  );
  if (!r.affectedRows) return false;
  if (e.amount !== 0) {
    await q.x("INSERT IGNORE INTO mlmbiz_wallets (member_id, program_id) VALUES (?, ?)", [e.memberId, e.programId]);
    const earned = !MOVES.has(e.kind) && e.amount > 0 ? e.amount : 0;
    await q.x("UPDATE mlmbiz_wallets SET balance = balance + ?, total_earned = total_earned + ? WHERE member_id = ?", [e.amount, earned, e.memberId]);
  }
  return true;
}

// ── loading ─────────────────────────────────────────────────────────────────────────────────────────────────────────
type NodeRow = { id: number; parent_id: number | null; sponsor_id: number | null; side: Side | null; seq: number; pv_cycle: number; rank_no: number; is_root: number; name: string; age: number };

async function loadNodes(q: Q, programId: number): Promise<SimNode[]> {
  const rows = await q.q<NodeRow>(
    `SELECT id, parent_id, sponsor_id, side, seq, pv_cycle, rank_no, is_root, name, DATEDIFF(NOW(), joined_at) AS age
     FROM mlmbiz_members WHERE program_id = ? AND (parent_id IS NOT NULL OR is_root = 1)`,
    [programId],
  );
  return rows.map((r) => ({ id: r.id, parentId: r.parent_id, sponsorId: r.sponsor_id, side: r.side, seq: r.seq, pv: num(r.pv_cycle), repv: 0, noPay: r.is_root === 1, name: r.name, rank: r.rank_no, ageDays: num(r.age) }));
}

type VolRow = { member_id: number; left_carry: number; mid_carry: number; right_carry: number; left_total: number; mid_total: number; right_total: number; opened: number; matched_total: number; flushed_total: number; pv_total: number; reentries: number };
type UseRow = { member_id: number; component: string; d: number; w: number; c: number; t: number };

async function loadState(q: Q, program: ProgramRow): Promise<State> {
  const state: State = {};
  const vols = await q.q<VolRow>(
    `SELECT v.member_id, v.left_carry, v.mid_carry, v.right_carry, v.left_total, v.mid_total, v.right_total, v.opened, v.matched_total, v.flushed_total, m.pv_total, m.reentries
     FROM mlmbiz_volume v JOIN mlmbiz_members m ON m.id = v.member_id WHERE v.program_id = ?`,
    [program.id],
  );
  for (const v of vols) {
    const s = newMState();
    Object.assign(s, { L: num(v.left_carry), M: num(v.mid_carry), R: num(v.right_carry), tL: num(v.left_total), tM: num(v.mid_total), tR: num(v.right_total), opened: v.opened === 1, matched: num(v.matched_total), flushed: num(v.flushed_total), pvTotal: num(v.pv_total), reentries: num(v.reentries) });
    state[v.member_id] = s;
  }
  const uses = await q.q<UseRow>(
    `SELECT member_id, component,
            SUM(IF(created_at >= CURDATE(), amount, 0)) AS d,
            SUM(IF(YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1), amount, 0)) AS w,
            SUM(IF(created_at >= ?, amount, 0)) AS c,
            SUM(amount) AS t
     FROM mlmbiz_ledger WHERE program_id = ? AND component IS NOT NULL AND amount > 0 AND kind NOT IN ('withdrawal','withdrawal_refund','wallet_spend','flush','adjustment')
     GROUP BY member_id, component`,
    [program.cycle_started_at ?? "2000-01-01 00:00:00", program.id],
  );
  for (const u of uses) {
    const s = (state[u.member_id] ??= newMState());
    s.used[u.component] = { day: num(u.d), week: num(u.w), cycle: num(u.c), total: num(u.t) };
    s.day += num(u.d);
    s.week += num(u.w);
  }
  return state;
}

const snap = (s: MState) => JSON.stringify([s.L, s.M, s.R, s.tL, s.tM, s.tR, s.opened, s.matched, s.flushed, s.reentries]);

async function saveState(q: Q, programId: number, state: State, before: Map<number, string>) {
  for (const [idStr, s] of Object.entries(state)) {
    const id = Number(idStr);
    if (before.get(id) === snap(s)) continue;
    await q.x(
      `INSERT INTO mlmbiz_volume (member_id, program_id, left_total, right_total, mid_total, left_carry, right_carry, mid_carry, opened, matched_total, flushed_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE left_total = VALUES(left_total), right_total = VALUES(right_total), mid_total = VALUES(mid_total), left_carry = VALUES(left_carry),
         right_carry = VALUES(right_carry), mid_carry = VALUES(mid_carry), opened = VALUES(opened), matched_total = VALUES(matched_total), flushed_total = VALUES(flushed_total)`,
      [id, programId, s.tL, s.tR, s.tM, s.L, s.R, s.M, s.opened ? 1 : 0, s.matched, s.flushed],
    );
    if (s.reentries) await q.x("UPDATE mlmbiz_members SET reentries = ? WHERE id = ?", [s.reentries, id]);
  }
}

async function lockProgram(q: Q, id: number): Promise<ProgramRow | null> {
  return (await q.q<ProgramRow>("SELECT id, eb_vendor_id, slug, status, plan_json, pv_ratio, cycle_key, cycle_started_at, created_at FROM mlmbiz_programs WHERE id = ? FOR UPDATE", [id]))[0] ?? null;
}

const toLedger = (programId: number, p: Payout, orderId: number | null): Posting => ({ programId, memberId: p.memberId, kind: p.kind, component: p.component, amount: p.amount, volume: p.volume ?? null, orderId, sourceId: p.sourceId ?? null, key: p.key, note: p.note });

// ── order commission ────────────────────────────────────────────────────────────────────────────────────────────────
type OrderRow = { id: number; program_id: number; member_id: number; pv: number; payment_status: string; commission_run_at: string | null };
type MemberRow = { id: number; parent_id: number | null; is_root: number; first_order_at: string | null };

/** Applies the programme's plan to one PAID order, exactly once. Safe to call again (payment webhook, staff, retry). */
export async function processOrder(q: Q, orderId: number): Promise<{ ok: boolean; message: string; total?: number; pending?: boolean }> {
  const o0 = (await q.q<OrderRow>("SELECT id, program_id, member_id, pv, payment_status, commission_run_at FROM mlmbiz_orders WHERE id = ?", [orderId]))[0];
  if (!o0) return { ok: false, message: "Order not found." };
  const program = await lockProgram(q, o0.program_id); // serialises every order of a programme
  if (!program) return { ok: false, message: "Programme not found." };
  const o = (await q.q<OrderRow>("SELECT id, program_id, member_id, pv, payment_status, commission_run_at FROM mlmbiz_orders WHERE id = ? FOR UPDATE", [orderId]))[0]!;
  if (o.commission_run_at) return { ok: true, message: "Plan already applied to this order." };
  if (o.payment_status !== "paid") return { ok: false, message: "Order isn't paid yet." };
  const plan = parsePlan(program.plan_json);
  if (!plan || program.status !== "live") return { ok: true, pending: true, message: "Programme isn't live — commission will run when it is." };
  const m = (await q.q<MemberRow>("SELECT id, parent_id, is_root, first_order_at FROM mlmbiz_members WHERE id = ? FOR UPDATE", [o.member_id]))[0];
  if (!m) return { ok: false, message: "Member not found." };
  if (m.parent_id == null && !m.is_root) return { ok: true, pending: true, message: "Waiting for the member to be placed in the team." };
  const first = !m.first_order_at;
  const state = await loadState(q, program);
  const before = new Map(Object.entries(state).map(([k, v]) => [Number(k), snap(v)]));
  await q.x("UPDATE mlmbiz_members SET pv_cycle = pv_cycle + ?, pv_total = pv_total + ?, first_order_at = COALESCE(first_order_at, NOW()), last_order_at = NOW(), status = 'active' WHERE id = ?", [o.pv, o.pv, m.id]);
  const tree = buildTree(plan, await loadNodes(q, program.id));
  const payouts = evaluateEvent(plan, tree, state, { id: `o${o.id}`, memberId: m.id, pv: num(o.pv), first });
  let total = 0;
  for (const p of payouts) if (await post(q, toLedger(program.id, p, o.id))) total = r2(total + p.amount);
  await saveState(q, program.id, state, before);
  await q.x("UPDATE mlmbiz_orders SET commission_total = ?, commission_run_at = NOW(), is_repurchase = ? WHERE id = ?", [total, first ? 0 : 1, o.id]);
  return { ok: true, total, message: total ? `Commission ₹${total} credited.` : "No commission on this order." };
}

// ── cycle close ─────────────────────────────────────────────────────────────────────────────────────────────────────
export async function closeCycleRun(q: Q, programId: number, cycleKey?: string): Promise<{ ok: boolean; message: string }> {
  const program = await lockProgram(q, programId);
  const plan = parsePlan(program?.plan_json);
  if (!program || !plan) return { ok: false, message: "Programme has no plan." };
  const key = cycleKey || cycleKeyNow(plan.rules.cycle);
  const dup = await q.q("SELECT id FROM mlmbiz_cycles WHERE program_id = ? AND cycle_key = ?", [programId, key]);
  if (dup.length) return { ok: true, message: `Cycle ${key} was already closed.` };
  const state = await loadState(q, program);
  const before = new Map(Object.entries(state).map(([k, v]) => [Number(k), snap(v)]));
  const nodes = await loadNodes(q, programId);
  const tree = buildTree(plan, nodes);
  const totalPV = r2(tree.all().reduce((t, n) => t + (n.noPay ? 0 : n.pvCycle), 0));
  const cc = closeCycle(plan, tree, state, { cycleKey: key, totalPV });
  let paid = 0;
  for (const p of cc.payouts) if (await post(q, toLedger(programId, p, null))) paid = r2(paid + p.amount);
  let flushedPV = 0;
  for (const f of cc.flushed) {
    const t = r2(f.L + f.M + f.R);
    flushedPV = r2(flushedPV + t);
    await post(q, { programId, memberId: f.memberId, kind: "flush", amount: 0, volume: t, key: `flush:${key}:${f.memberId}`, note: `Carry flushed at cycle ${key}: L ${f.L} / M ${f.M} / R ${f.R}` });
  }
  await saveState(q, programId, state, before);
  // Ranks held next cycle = what each member earned in the cycle that just closed (recomputed without the old rank).
  const fresh = buildTree(plan, nodes.map((n) => ({ ...n, rank: 0 })));
  for (const n of fresh.all()) await q.x("UPDATE mlmbiz_members SET rank_no = ? WHERE id = ? AND rank_no <> ?", [n.rankNo, n.id, n.rankNo]);
  await q.x("UPDATE mlmbiz_members SET pv_cycle = 0 WHERE program_id = ?", [programId]);
  await q.x("UPDATE mlmbiz_programs SET cycle_key = ?, cycle_started_at = NOW() WHERE id = ?", [key, programId]);
  await q.x("INSERT INTO mlmbiz_cycles (program_id, cycle_key, total_pv, paid_total, flushed_pv) VALUES (?, ?, ?, ?, ?)", [programId, key, totalPV, paid, flushedPV]);
  return { ok: true, message: `Cycle ${key} closed: ${totalPV} PV, ₹${paid} paid, ${flushedPV} PV flushed.` };
}

// ── members & placement ─────────────────────────────────────────────────────────────────────────────────────────────
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 7 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");

export async function createMember(q: Q, m: { programId: number; name: string; email: string; mobile?: string | null; passwordHash?: string | null; state?: string | null; city?: string | null; sponsorId?: number | null; preferredSide?: Side | null; root?: boolean }): Promise<number> {
  for (let i = 0; i < 8; i++) {
    try {
      const r = await q.x(
        `INSERT INTO mlmbiz_members (program_id, code, is_root, name, email, mobile, password_hash, state, city, sponsor_id, preferred_side, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.programId, newCode(), m.root ? 1 : 0, m.name, m.email.toLowerCase(), m.mobile ?? null, m.passwordHash ?? null, m.state ?? null, m.city ?? null, m.sponsorId ?? null, m.preferredSide ?? null, m.root ? "active" : "waiting"],
      );
      return r.insertId;
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code === "ER_DUP_ENTRY" && /uq_prog_code/.test(err.message ?? "")) continue;
      throw e;
    }
  }
  throw new Error("Could not create a referral code");
}

/** The brand itself is the top of the tree. Created once when the programme first goes live. */
export async function ensureRoot(q: Q, programId: number, brand: { name: string; email: string }): Promise<number> {
  const ex = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND is_root = 1 LIMIT 1", [programId]))[0];
  if (ex) return ex.id;
  const id = await createMember(q, { programId, name: brand.name, email: `brand+${programId}@${brand.email.split("@")[1] ?? "sky.local"}`, root: true });
  await q.x("UPDATE mlmbiz_members SET seq = 0, placed_at = NOW() WHERE id = ?", [id]);
  await q.x("INSERT IGNORE INTO mlmbiz_closure (ancestor_id, descendant_id, depth, leg) VALUES (?, ?, 0, NULL)", [id, id]);
  await q.x("INSERT IGNORE INTO mlmbiz_volume (member_id, program_id) VALUES (?, ?)", [id, programId]);
  await q.x("INSERT IGNORE INTO mlmbiz_wallets (member_id, program_id) VALUES (?, ?)", [id, programId]);
  return id;
}

async function outerSlot(q: Q, programId: number, from: number, side: Side): Promise<number> {
  let cur = from;
  for (let i = 0; i < 100000; i++) {
    const c = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND parent_id = ? AND side = ? FOR UPDATE", [programId, cur, side]))[0];
    if (!c) return cur;
    cur = c.id;
  }
  throw new Error("Tree too deep");
}

async function matrixSlot(q: Q, programId: number, from: number, width: number): Promise<number> {
  let frontier = [from];
  for (let d = 0; d < 60 && frontier.length; d++) {
    const kids = await q.q<{ id: number; parent_id: number }>("SELECT id, parent_id FROM mlmbiz_members WHERE program_id = ? AND parent_id IN (?) ORDER BY seq, id", [programId, frontier]);
    const count = new Map<number, number>();
    for (const k of kids) count.set(k.parent_id, (count.get(k.parent_id) ?? 0) + 1);
    for (const f of frontier) if ((count.get(f) ?? 0) < width) return f;
    frontier = kids.map((k) => k.id);
  }
  throw new Error("Matrix is full");
}

export type PlaceTarget = { parentId: number; side: Side | null };

/** Puts a waiting member in the tree: where the plan says (auto) or exactly where the sponsor dropped them (target). */
export async function placeMember(q: Q, programId: number, memberId: number, target?: PlaceTarget, opts: { anyParent?: boolean } = {}): Promise<{ ok: boolean; error?: string }> {
  const program = await lockProgram(q, programId);
  const plan = parsePlan(program?.plan_json);
  if (!program || !plan) return { ok: false, error: "Programme has no plan." };
  const m = (await q.q<{ id: number; parent_id: number | null; sponsor_id: number | null; preferred_side: Side | null; is_root: number }>("SELECT id, parent_id, sponsor_id, preferred_side, is_root FROM mlmbiz_members WHERE id = ? AND program_id = ? FOR UPDATE", [memberId, programId]))[0];
  if (!m) return { ok: false, error: "Member not found." };
  if (m.parent_id != null || m.is_root) return { ok: true };
  const root = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND is_root = 1", [programId]))[0];
  if (!root) return { ok: false, error: "Programme has no root yet." };
  const sponsor = m.sponsor_id ?? root.id;
  const structure = structureOf(plan);
  let parent: number;
  let side: Side | null = null;
  if (target) {
    const p = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE id = ? AND program_id = ? AND (parent_id IS NOT NULL OR is_root = 1)", [target.parentId, programId]))[0];
    if (!p) return { ok: false, error: "That spot isn't in the team." };
    const within = opts.anyParent || target.parentId === sponsor || (await q.q("SELECT 1 FROM mlmbiz_closure WHERE ancestor_id = ? AND descendant_id = ?", [sponsor, target.parentId])).length > 0;
    if (!within) return { ok: false, error: "You can only place people under yourself or your team." };
    parent = target.parentId;
    if (structure === "binary" || structure === "trinary") {
      side = target.side;
      if (!side || (structure === "binary" && side === "M")) return { ok: false, error: "Pick the left or right slot." };
      if ((await q.q("SELECT 1 FROM mlmbiz_members WHERE program_id = ? AND parent_id = ? AND side = ?", [programId, parent, side])).length) return { ok: false, error: "That slot is taken." };
    } else if (structure === "matrix") {
      const c = (await q.q<{ n: number }>("SELECT COUNT(*) AS n FROM mlmbiz_members WHERE program_id = ? AND parent_id = ?", [programId, parent]))[0]!;
      if (num(c.n) >= matrixWidth(plan)) return { ok: false, error: "That row is full." };
    }
  } else if (structure === "binary" || structure === "trinary") {
    side = m.preferred_side && !(structure === "binary" && m.preferred_side === "M") ? m.preferred_side : null;
    if (!side) {
      const c = (await q.q<{ l: number; r: number }>("SELECT SUM(leg = 'L') AS l, SUM(leg = 'R') AS r FROM mlmbiz_closure WHERE ancestor_id = ? AND depth > 0", [sponsor]))[0];
      side = num(c?.l) <= num(c?.r) ? "L" : "R";
    }
    parent = await outerSlot(q, programId, sponsor, side);
  } else if (structure === "matrix") parent = await matrixSlot(q, programId, sponsor, matrixWidth(plan));
  else if (structure === "line") parent = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND (parent_id IS NOT NULL OR is_root = 1) ORDER BY seq DESC, id DESC LIMIT 1", [programId]))[0]?.id ?? root.id;
  else parent = sponsor;

  const seq = num((await q.q<{ s: number }>("SELECT COALESCE(MAX(seq), 0) + 1 AS s FROM mlmbiz_members WHERE program_id = ?", [programId]))[0]?.s);
  await q.x("UPDATE mlmbiz_members SET parent_id = ?, side = ?, seq = ?, status = 'active', placed_at = NOW() WHERE id = ?", [parent, side, seq, memberId]);
  await q.x("INSERT INTO mlmbiz_closure (ancestor_id, descendant_id, depth, leg) SELECT ancestor_id, ?, depth + 1, COALESCE(leg, ?) FROM mlmbiz_closure WHERE descendant_id = ?", [memberId, side, parent]);
  await q.x("INSERT IGNORE INTO mlmbiz_closure (ancestor_id, descendant_id, depth, leg) VALUES (?, ?, 0, NULL)", [memberId, memberId]);
  await q.x("INSERT IGNORE INTO mlmbiz_volume (member_id, program_id) VALUES (?, ?)", [memberId, programId]);
  await q.x("INSERT IGNORE INTO mlmbiz_wallets (member_id, program_id) VALUES (?, ?)", [memberId, programId]);
  // Orders paid while waiting are applied now, in order.
  const pending = await q.q<{ id: number }>("SELECT id FROM mlmbiz_orders WHERE member_id = ? AND payment_status = 'paid' AND commission_run_at IS NULL ORDER BY id", [memberId]);
  for (const o of pending) await processOrder(q, o.id);
  return { ok: true };
}
