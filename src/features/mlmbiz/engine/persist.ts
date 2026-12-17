// Database side of the plan engine. Takes a tiny query interface (Q) so the same code runs inside Next.js server actions
// (via src/lib/db.ts transactions) and in scripts (plain mysql2). Always call inside ONE transaction.
//
// SCALE: one order touches only the buyer's ancestors. Placement ancestors come from mlmbiz_closure, the sponsor line from a
// recursive CTE (max SPONSOR_DEPTH levels), per-member stats (group PV, directs per leg, leg counters, matched cycles) are stored
// columns kept up to date incrementally — never a scan of the whole programme. Only the cycle close reads everyone.
// Money safety: every ledger row has a UNIQUE idem_key; an order is applied once (commission_run_at, programme row locked).
import { randomInt } from "node:crypto";
import { buildTree, closeCycle, evaluateEvent, legCaps, legMinOf, matrixWidth, newMState, r2, rankFor, rankRewards, rankUps, structureOf } from "./evaluate";
import { M, renderMsg } from "./messages/en";
import type { HeldItem, MState, Msg, Payout, Plan, PayoutRules, Side, SimNode, State } from "./types";

export type Q = {
  q: <T>(sql: string, params?: unknown[]) => Promise<T[]>;
  x: (sql: string, params?: unknown[]) => Promise<{ insertId: number; affectedRows: number }>;
};

export type ProgramRow = { id: number; eb_vendor_id: number; slug: string; status: string; plan_json: string | null; pv_ratio: number; cycle_key: string | null; cycle_started_at: string | null; created_at: string };
const num = (v: unknown) => Number(v ?? 0) || 0;
/** Sponsor lines deeper than this earn nothing from a single event (also bounds the recursive query). */
export const SPONSOR_DEPTH = 100;

export const parsePlan = (json: string | null | undefined): Plan | null => {
  try {
    const p = JSON.parse(String(json));
    if (!p || !Array.isArray(p.components)) return null;
    return { components: p.components, ranks: Array.isArray(p.ranks) ? p.ranks : [], offers: Array.isArray(p.offers) ? p.offers : undefined, volume: p.volume ?? undefined, structure: p.structure ?? undefined, payoutRules: Array.isArray(p.payoutRules) ? p.payoutRules : undefined, labels: p.labels ?? undefined, rules: { spillEligible: true, activePV: 500, placement: "auto", cycle: "monthly", repurchaseCounts: true, ...(p.rules ?? {}) } };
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
const MOVES = new Set(["withdrawal", "withdrawal_refund", "wallet_spend", "flush", "admin_charge", "tds"]);
export type Posting = { programId: number; memberId: number; kind: string; component?: string | null; amount: number; volume?: number | null; orderId?: number | null; sourceId?: number | null; key: string; note?: string | null; noteMsg?: Msg | null; by?: number | null };
/** Flattens a Msg into the columns note_key / note_params (JSON) so histories can be shown in any language. */
export const noteCols = (m?: Msg | null): [string | null, string | null] => (m ? [m.k, JSON.stringify(m.p ?? {})] : [null, null]);

/** Writes one ledger row and moves the wallet, exactly once per key. Returns false when the key already existed. */
export async function post(q: Q, e: Posting): Promise<boolean> {
  const r = await q.x(
    "INSERT IGNORE INTO mlmbiz_ledger (program_id, member_id, kind, component, amount, volume, order_id, source_member_id, idem_key, note, note_key, note_params, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [e.programId, e.memberId, e.kind, e.component ?? null, e.amount, e.volume ?? null, e.orderId ?? null, e.sourceId ?? null, e.key, ((e.noteMsg ? renderMsg(e.noteMsg) : e.note) ?? "").slice(0, 250) || null, noteCols(e.noteMsg)[0], noteCols(e.noteMsg)[1]?.slice(0, 900) ?? null, e.by ?? null],
  );
  if (!r.affectedRows) return false;
  if (e.amount !== 0) {
    await q.x("INSERT IGNORE INTO mlmbiz_wallets (member_id, program_id) VALUES (?, ?)", [e.memberId, e.programId]);
    const earned = !MOVES.has(e.kind) && e.amount > 0 ? e.amount : 0;
    await q.x("UPDATE mlmbiz_wallets SET balance = balance + ?, total_earned = total_earned + ? WHERE member_id = ?", [e.amount, earned, e.memberId]);
  }
  return true;
}

/** An earning: the gross row, then the programme's admin charge and TDS as separate negative rows (own idempotency keys). */
export async function postEarning(q: Q, payout: PayoutRules | undefined, e: Posting): Promise<boolean> {
  if (!(await post(q, e))) return false;
  if (payout && e.amount > 0) {
    const adm = r2((e.amount * num(payout.adminChargePct)) / 100);
    const tds = r2((e.amount * num(payout.tdsPct)) / 100);
    if (adm > 0) await post(q, { programId: e.programId, memberId: e.memberId, kind: "admin_charge", amount: -adm, orderId: e.orderId, key: `${e.key}:adm`, noteMsg: M("led.admin_charge", { pct: payout.adminChargePct }) });
    if (tds > 0) await post(q, { programId: e.programId, memberId: e.memberId, kind: "tds", amount: -tds, orderId: e.orderId, key: `${e.key}:tds`, noteMsg: M("led.tds", { pct: payout.tdsPct }) });
  }
  return true;
}

const toLedger = (programId: number, p: Payout, orderId: number | null): Posting => ({
  programId, memberId: p.memberId, kind: p.kind, component: p.component, amount: p.amount, volume: p.volume ?? null, orderId, sourceId: p.sourceId ?? null, key: p.key, note: p.note,
  // _capped / _released are flags for the UI: show the "(capped)" / "(released)" suffix keys after the note.
  noteMsg: { k: p.noteMsg.k, p: { ...(p.noteMsg.p ?? {}), ...(p.capped ? { _capped: 1 } : {}), ...(p.released ? { _released: 1 } : {}) } },
});

// ── loading (upline only) ───────────────────────────────────────────────────────────────────────────────────────────
type MRow = {
  id: number; parent_id: number | null; sponsor_id: number | null; side: Side | null; seq: number; pv_cycle: number; rank_no: number; is_root: number; name: string;
  activated: number; offer_id: string | null; autoship: number; gpv_cycle: number; directs: number; directs_l: number; directs_m: number; directs_r: number; direct_idx: number;
  active_months: number; legs_l: number; legs_m: number; legs_r: number; age: number; cycles: number;
};
const MFROM = `mlmbiz_members m LEFT JOIN mlmbiz_volume v ON v.member_id = m.id`;
const MCOLS = `m.id, m.parent_id, m.sponsor_id, m.side, m.seq, m.pv_cycle, m.rank_no, m.is_root, m.name, m.activated, m.offer_id, (m.autoship_until IS NOT NULL AND m.autoship_until > NOW()) AS autoship,
  m.gpv_cycle, m.directs, m.directs_l, m.directs_m, m.directs_r, m.direct_idx, m.active_months, m.legs_l, m.legs_m, m.legs_r, DATEDIFF(NOW(), m.joined_at) AS age, COALESCE(v.cycles_total, 0) AS cycles`;

const toNode = (r: MRow): SimNode => ({
  id: r.id, parentId: r.parent_id, sponsorId: r.sponsor_id, side: r.side, seq: r.seq, pv: num(r.pv_cycle), repv: 0, noPay: r.is_root === 1, name: r.name, rank: r.rank_no,
  ageDays: num(r.age), offerId: r.offer_id ?? undefined, activated: r.activated === 1 || r.is_root === 1, autoship: r.autoship === 1,
  gpv: num(r.gpv_cycle), directs: num(r.directs), legDirects: { L: num(r.directs_l), M: num(r.directs_m), R: num(r.directs_r) }, legCount: { L: num(r.legs_l), M: num(r.legs_m), R: num(r.legs_r) },
  directIndex: num(r.direct_idx), activeMonths: num(r.active_months), cycles: num(r.cycles),
});

const fetchRows = async (q: Q, ids: number[]) => (ids.length ? q.q<MRow>(`SELECT ${MCOLS} FROM ${MFROM} WHERE m.id IN (?)`, [ids]) : []);

/** The few members one event can touch: buyer, sponsor line, placement ancestors (+ sponsors of earners for matching, neighbours in line/board). */
async function loadUpline(q: Q, plan: Plan, programId: number, buyerId: number): Promise<SimNode[]> {
  const sponsors = await q.q<{ id: number }>(
    `WITH RECURSIVE up (id, sponsor_id, d) AS (
       SELECT id, sponsor_id, 0 FROM mlmbiz_members WHERE id = ?
       UNION ALL SELECT m.id, m.sponsor_id, up.d + 1 FROM mlmbiz_members m JOIN up ON m.id = up.sponsor_id WHERE up.d < ?
     ) SELECT id FROM up`,
    [buyerId, SPONSOR_DEPTH],
  );
  const placers = await q.q<{ ancestor_id: number }>("SELECT ancestor_id FROM mlmbiz_closure WHERE descendant_id = ?", [buyerId]);
  const rows = new Map<number, MRow>();
  let need = new Set<number>([...sponsors.map((s) => s.id), ...placers.map((p) => p.ancestor_id)]);
  const matchLevels = Math.max(0, ...plan.components.filter((c) => c.type === "matching").map((c) => (Array.isArray(c.params.pcts) ? (c.params.pcts as number[]).length : num(c.params.levels) || 3)));
  for (let round = 0; need.size && round <= matchLevels; round++) {
    const got = await fetchRows(q, [...need]);
    for (const r of got) rows.set(r.id, r);
    need = new Set(got.map((r) => r.sponsor_id).filter((x): x is number => x != null && !rows.has(x)));
    if (!matchLevels) break;
  }
  const me = rows.get(buyerId);
  if (me && plan.components.some((c) => c.type === "monoline" || c.type === "board")) {
    const span = Math.max(1, ...plan.components.map((c) => (c.type === "monoline" ? num(c.params.n) : c.type === "board" ? num(c.params.boardSize) : 0)));
    const near = await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND is_root = 0 AND seq > 0 AND seq <= ? AND seq > ? ORDER BY seq", [programId, me.seq, me.seq - span - 1]);
    for (const r of await fetchRows(q, near.map((n) => n.id).filter((i) => !rows.has(i)))) rows.set(r.id, r);
  }
  const nodes = [...rows.values()].map(toNode);
  const mx = plan.components.find((c) => c.type === "matrix");
  if (mx) {
    const depth = Math.max(1, num(mx.params.depth) || 3);
    const cnt = await q.q<{ ancestor_id: number; n: number }>("SELECT ancestor_id, COUNT(*) AS n FROM mlmbiz_closure WHERE ancestor_id IN (?) AND depth BETWEEN 1 AND ? GROUP BY ancestor_id", [[...rows.keys()], depth]);
    const by = new Map(cnt.map((c) => [c.ancestor_id, num(c.n)]));
    for (const n of nodes) n.within = by.get(n.id) ?? 0;
  }
  return nodes;
}

async function loadAll(q: Q, programId: number): Promise<SimNode[]> {
  return (await q.q<MRow>(`SELECT ${MCOLS} FROM ${MFROM} WHERE m.program_id = ? AND (m.parent_id IS NOT NULL OR m.is_root = 1)`, [programId])).map(toNode);
}

type VolRow = { member_id: number; left_carry: number; mid_carry: number; right_carry: number; left_total: number; mid_total: number; right_total: number; opened: number; matched_total: number; flushed_total: number; cycles_total: number; pv_total: number; reentries: number };
type UseRow = { member_id: number; component: string; d: number; w: number; c: number };
const WEEK_START = "DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)";

/** Engine state for the given members (null = the whole programme). Cap usage comes from the ledger, bounded to the open week / cycle. */
async function loadState(q: Q, program: ProgramRow, plan: Plan, ids: number[] | null): Promise<State> {
  const state: State = {};
  const where = ids ? "v.member_id IN (?)" : "v.program_id = ?";
  const arg = ids ?? program.id;
  if (ids && !ids.length) return state;
  const vols = await q.q<VolRow>(
    `SELECT v.member_id, v.left_carry, v.mid_carry, v.right_carry, v.left_total, v.mid_total, v.right_total, v.opened, v.matched_total, v.flushed_total, v.cycles_total, m.pv_total, m.reentries
     FROM mlmbiz_volume v JOIN mlmbiz_members m ON m.id = v.member_id WHERE ${where}`,
    [arg],
  );
  for (const v of vols) {
    const s = newMState();
    Object.assign(s, { L: num(v.left_carry), M: num(v.mid_carry), R: num(v.right_carry), tL: num(v.left_total), tM: num(v.mid_total), tR: num(v.right_total), opened: v.opened === 1, matched: num(v.matched_total), flushed: num(v.flushed_total), cycles: num(v.cycles_total), pvTotal: num(v.pv_total), reentries: num(v.reentries) });
    state[v.member_id] = s;
  }
  const since = program.cycle_started_at ?? "2000-01-01 00:00:00";
  const lw = ids ? "l.member_id IN (?)" : "l.program_id = ?";
  const uses = await q.q<UseRow>(
    `SELECT l.member_id, l.component, SUM(IF(l.created_at >= CURDATE(), l.amount, 0)) AS d, SUM(IF(l.created_at >= ${WEEK_START}, l.amount, 0)) AS w, SUM(IF(l.created_at >= ?, l.amount, 0)) AS c
     FROM mlmbiz_ledger l WHERE ${lw} AND l.created_at >= LEAST(?, ${WEEK_START}) AND l.component IS NOT NULL AND l.amount > 0 AND l.kind NOT IN ('withdrawal','withdrawal_refund','wallet_spend','flush','adjustment','admin_charge','tds')
     GROUP BY l.member_id, l.component`,
    [since, since, arg],
  );
  for (const u of uses) {
    const s = (state[u.member_id] ??= newMState());
    s.used[u.component] = { day: num(u.d), week: num(u.w), cycle: num(u.c), total: 0 };
    s.day += num(u.d);
    s.week += num(u.w);
  }
  const heldRows = await q.q<{ member_id: number; component: string; amount: number; volume: number | null; source_member_id: number | null; idem_key: string; note_key: string; note_params: string | null; gate_json: string }>(
    `SELECT member_id, component, amount, volume, source_member_id, idem_key, note_key, note_params, gate_json FROM mlmbiz_held h WHERE ${ids ? "h.member_id IN (?)" : "h.program_id = ?"} ORDER BY id`,
    [arg],
  );
  for (const h of heldRows) {
    const s = (state[h.member_id] ??= newMState());
    (s.held ??= []).push({ comp: h.component, amount: num(h.amount), volume: h.volume ?? undefined, sourceId: h.source_member_id ?? undefined, key: h.idem_key, note: { k: h.note_key, p: h.note_params ? JSON.parse(h.note_params) : {} }, gate: JSON.parse(h.gate_json) } satisfies HeldItem);
  }
  if (plan.components.some((c) => num(c.params.capTotal) > 0)) {
    const tot = await q.q<{ member_id: number; component: string; t: number }>(`SELECT l.member_id, l.component, SUM(l.amount) AS t FROM mlmbiz_ledger l WHERE ${lw} AND l.component IS NOT NULL AND l.amount > 0 GROUP BY l.member_id, l.component`, [arg]);
    for (const t of tot) {
      const s = (state[t.member_id] ??= newMState());
      (s.used[t.component] ??= { day: 0, week: 0, cycle: 0, total: 0 }).total = num(t.t);
    }
  }
  return state;
}

const snap = (s: MState) => JSON.stringify([s.L, s.M, s.R, s.tL, s.tM, s.tR, s.opened, s.matched, s.flushed, s.cycles, s.reentries, (s.held ?? []).map((h) => h.key)]);

async function saveState(q: Q, programId: number, state: State, before: Map<number, string>) {
  for (const [idStr, s] of Object.entries(state)) {
    const id = Number(idStr);
    if (before.get(id) === snap(s)) continue;
    await q.x(
      `INSERT INTO mlmbiz_volume (member_id, program_id, left_total, right_total, mid_total, left_carry, right_carry, mid_carry, opened, matched_total, flushed_total, cycles_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE left_total = VALUES(left_total), right_total = VALUES(right_total), mid_total = VALUES(mid_total), left_carry = VALUES(left_carry),
         right_carry = VALUES(right_carry), mid_carry = VALUES(mid_carry), opened = VALUES(opened), matched_total = VALUES(matched_total), flushed_total = VALUES(flushed_total), cycles_total = VALUES(cycles_total)`,
      [id, programId, s.tL, s.tR, s.tM, s.L, s.R, s.M, s.opened ? 1 : 0, s.matched, s.flushed, s.cycles],
    );
    if (s.reentries) await q.x("UPDATE mlmbiz_members SET reentries = ? WHERE id = ?", [s.reentries, id]);
    // Earnings waiting behind a qualification gate: replace this member's pot with the current one.
    await q.x("DELETE FROM mlmbiz_held WHERE member_id = ?", [id]);
    for (const h of s.held ?? [])
      await q.x(
        "INSERT IGNORE INTO mlmbiz_held (program_id, member_id, component, amount, volume, source_member_id, idem_key, note_key, note_params, gate_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [programId, id, h.comp, h.amount, h.volume ?? null, h.sourceId ?? null, h.key, h.note.k, JSON.stringify(h.note.p ?? {}).slice(0, 900), JSON.stringify(h.gate)],
      );
  }
}

async function lockProgram(q: Q, id: number): Promise<ProgramRow | null> {
  return (await q.q<ProgramRow>("SELECT id, eb_vendor_id, slug, status, plan_json, pv_ratio, cycle_key, cycle_started_at, created_at FROM mlmbiz_programs WHERE id = ? FOR UPDATE", [id]))[0] ?? null;
}

// ── order commission ────────────────────────────────────────────────────────────────────────────────────────────────
type OrderRow = { id: number; program_id: number; member_id: number; items: string; amount: number; pv: number; payment_status: string; commission_run_at: string | null; offer_code: string | null; kind: "join" | "renewal" | "product" };
const OCOLS = "id, program_id, member_id, items, amount, pv, payment_status, commission_run_at, offer_code, kind";
const CYCLE_DAYS = { monthly: 31, quarterly: 92, yearly: 366 } as const;

/** Applies the programme's plan to one PAID order, exactly once. Safe to call again (payment webhook, staff, retry). */
export async function processOrder(q: Q, orderId: number): Promise<{ ok: boolean; message: string; total?: number; pending?: boolean }> {
  const o0 = (await q.q<OrderRow>(`SELECT ${OCOLS} FROM mlmbiz_orders WHERE id = ?`, [orderId]))[0];
  if (!o0) return { ok: false, message: "Order not found." };
  const program = await lockProgram(q, o0.program_id); // serialises every order of a programme
  if (!program) return { ok: false, message: "Programme not found." };
  const o = (await q.q<OrderRow>(`SELECT ${OCOLS} FROM mlmbiz_orders WHERE id = ? FOR UPDATE`, [orderId]))[0]!;
  if (o.commission_run_at) return { ok: true, message: "Plan already applied to this order." };
  if (o.payment_status !== "paid") return { ok: false, message: "Order isn't paid yet." };
  const plan = parsePlan(program.plan_json);
  if (!plan || program.status !== "live") return { ok: true, pending: true, message: "Programme isn't live — commission will run when it is." };
  const m = (await q.q<{ id: number; parent_id: number | null; is_root: number; activated: number; sponsor_id: number | null }>("SELECT id, parent_id, is_root, activated, sponsor_id FROM mlmbiz_members WHERE id = ? FOR UPDATE", [o.member_id]))[0];
  if (!m) return { ok: false, message: "Member not found." };
  if (m.parent_id == null && !m.is_root) return { ok: true, pending: true, message: "Waiting for the member to be placed in the team." };

  const done = (total: number, msg: string) => q.x("UPDATE mlmbiz_orders SET commission_total = ?, commission_run_at = NOW() WHERE id = ?", [total, o.id]).then(() => ({ ok: true, total, message: msg }));
  const offer = plan.offers?.find((x) => x.id === o.offer_code);
  const first = m.activated !== 1;
  const kind = first ? "join" : o.kind === "join" ? "product" : o.kind;
  if (first) {
    // The minimum joining amount: a smaller first purchase counts for nothing yet (the member stays un-activated).
    const min = Math.max(num(plan.rules.minJoinAmount), num(offer?.minAmount));
    if (min > 0 && num(o.amount) < min) return done(0, `First purchase is below the minimum joining amount of ₹${min} — the plan starts once a purchase reaches it.`);
    await q.x("UPDATE mlmbiz_members SET activated = 1, offer_id = COALESCE(offer_id, ?) WHERE id = ?", [o.offer_code, m.id]);
  }
  const sub = offer?.kind === "subscription" || kind === "renewal";
  const autoship = sub ? `, autoship_until = DATE_ADD(NOW(), INTERVAL ${CYCLE_DAYS[offer?.cycle ?? "monthly"]} DAY)` : "";
  await q.x(`UPDATE mlmbiz_members SET pv_cycle = pv_cycle + ?, pv_total = pv_total + ?, first_order_at = COALESCE(first_order_at, NOW()), last_order_at = NOW(), status = 'active'${autoship} WHERE id = ?`, [o.pv, o.pv, m.id]);
  // Group PV climbs the sponsor line (one UPDATE over ≤ SPONSOR_DEPTH rows, found with a recursive CTE first so the UPDATE is a PK lookup).
  const line = await q.q<{ id: number }>(
    `WITH RECURSIVE up (id, sponsor_id, d) AS (
       SELECT id, sponsor_id, 0 FROM mlmbiz_members WHERE id = ? UNION ALL SELECT x.id, x.sponsor_id, up.d + 1 FROM mlmbiz_members x JOIN up ON x.id = up.sponsor_id WHERE up.d < ?) SELECT id FROM up`,
    [m.id, SPONSOR_DEPTH],
  );
  await q.x("UPDATE mlmbiz_members SET gpv_cycle = gpv_cycle + ? WHERE id IN (?)", [o.pv, line.map((r) => r.id)]);

  const nodes = await loadUpline(q, plan, program.id, m.id);
  const state = await loadState(q, program, plan, nodes.map((n) => n.id));
  const before = new Map(Object.entries(state).map(([k, v]) => [Number(k), snap(v)]));
  const tree = buildTree(plan, nodes);
  // Binary value of what was bought (money counted in the legs): per line from the order's items, else from the offer.
  let bv = 0;
  try { for (const it of JSON.parse(o.items || "[]") as { offerCode?: string; binaryValue?: number; qty?: number }[]) bv += (num(it.binaryValue) || num(plan.offers?.find((x) => x.id === it.offerCode)?.binaryValue)) * (num(it.qty) || 1); } catch { /* items without binary values */ }
  const payouts = evaluateEvent(plan, tree, state, { id: `o${o.id}`, memberId: m.id, pv: num(o.pv), amount: num(o.amount), bv: bv > 0 ? bv : undefined, first, kind, offerId: o.offer_code ?? undefined });
  let total = 0;
  for (const p of payouts) if (await postEarning(q, plan.rules.payout, toLedger(program.id, p, o.id))) total = r2(total + p.amount);
  // Ranks can now be higher (matched cycles, directs, group PV): store them and pay one-time rewards.
  const ups = rankUps(plan, tree, state, nodes.map((n) => n.id));
  for (const r of rankRewards(plan, ups)) if (await postEarning(q, plan.rules.payout, toLedger(program.id, r, o.id))) total = r2(total + r.amount);
  for (const u of ups) await q.x("UPDATE mlmbiz_members SET rank_no = ? WHERE id = ? AND rank_no < ?", [u.to, u.memberId, u.to]);
  await saveState(q, program.id, state, before);
  await q.x("UPDATE mlmbiz_orders SET is_repurchase = ? WHERE id = ?", [first ? 0 : 1, o.id]);
  return done(total, total ? `Commission ₹${total} credited.` : "No commission on this order.");
}

// ── cycle close ─────────────────────────────────────────────────────────────────────────────────────────────────────
export async function closeCycleRun(q: Q, programId: number, cycleKey?: string): Promise<{ ok: boolean; message: string }> {
  const program = await lockProgram(q, programId);
  const plan = parsePlan(program?.plan_json);
  if (!program || !plan) return { ok: false, message: "Programme has no plan." };
  const key = cycleKey || cycleKeyNow(plan.rules.cycle);
  const dup = await q.q("SELECT id FROM mlmbiz_cycles WHERE program_id = ? AND cycle_key = ?", [programId, key]);
  if (dup.length) return { ok: true, message: `Cycle ${key} was already closed.` };
  const state = await loadState(q, program, plan, null);
  const before = new Map(Object.entries(state).map(([k, v]) => [Number(k), snap(v)]));
  const nodes = await loadAll(q, programId);
  const tree = buildTree(plan, nodes);
  const totalPV = r2(tree.all().reduce((t, n) => t + (n.noPay ? 0 : n.pvCycle), 0));
  const cc = closeCycle(plan, tree, state, { cycleKey: key, totalPV });
  let paid = 0;
  for (const p of cc.payouts) if (await postEarning(q, plan.rules.payout, toLedger(programId, p, null))) paid = r2(paid + p.amount);
  let flushedPV = 0;
  for (const f of cc.flushed) {
    const t = r2(f.L + f.M + f.R);
    flushedPV = r2(flushedPV + t);
    await post(q, { programId, memberId: f.memberId, kind: "flush", amount: 0, volume: t, key: `flush:${key}:${f.memberId}`, noteMsg: M("led.flush", { key, l: f.L, m: f.M, r: f.R }) });
  }
  await saveState(q, programId, state, before);
  // Rank held next cycle = what the member's stats say now; active months count cycles in which the member was active.
  for (const n of tree.all()) {
    if (n.noPay) continue;
    const rank = rankFor(plan.ranks, { gpv: n.gpv, directs: n.directs, pv: n.pvCycle, cycles: state[n.id]?.cycles ?? n.cycles, legMin: legMinOf(plan, n), activeMonths: n.activeMonths });
    const active = plan.rules.activePV > 0 ? n.pvCycle >= plan.rules.activePV : n.pvCycle > 0;
    if (rank !== n.rankNo || active) await q.x("UPDATE mlmbiz_members SET rank_no = ?, active_months = active_months + ? WHERE id = ?", [Math.max(rank, 0), active ? 1 : 0, n.id]);
  }
  await q.x("UPDATE mlmbiz_members SET pv_cycle = 0, gpv_cycle = 0 WHERE program_id = ?", [programId]);
  await q.x("UPDATE mlmbiz_programs SET cycle_key = ?, cycle_started_at = NOW() WHERE id = ?", [key, programId]);
  await q.x("INSERT INTO mlmbiz_cycles (program_id, cycle_key, total_pv, paid_total, flushed_pv) VALUES (?, ?, ?, ?, ?)", [programId, key, totalPV, paid, flushedPV]);
  return { ok: true, message: `Cycle ${key} closed: ${totalPV} PV, ₹${paid} paid, ${flushedPV} PV flushed.` };
}

// ── members & placement ─────────────────────────────────────────────────────────────────────────────────────────────
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 7 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");

export async function createMember(q: Q, m: { programId: number; name: string; email: string; mobile?: string | null; passwordHash?: string | null; state?: string | null; city?: string | null; sponsorId?: number | null; preferredSide?: Side | null; root?: boolean; activated?: boolean; offerId?: string | null }): Promise<number> {
  for (let i = 0; i < 8; i++) {
    try {
      const r = await q.x(
        `INSERT INTO mlmbiz_members (program_id, code, is_root, name, email, mobile, password_hash, state, city, sponsor_id, preferred_side, status, activated, offer_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.programId, newCode(), m.root ? 1 : 0, m.name, m.email.toLowerCase(), m.mobile ?? null, m.passwordHash ?? null, m.state ?? null, m.city ?? null, m.sponsorId ?? null, m.preferredSide ?? null, m.root ? "active" : "waiting", m.root || m.activated ? 1 : 0, m.offerId ?? null],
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

const SIDES: Side[] = ["L", "M", "R"];

/** First free slot under `sponsor`, level by level (balanced spill), optionally only inside one leg. Uses closure + child_count: no tree walk. */
async function firstFree(q: Q, programId: number, sponsor: number, maxKids: number, leg: Side | null): Promise<number | null> {
  const row = (await q.q<{ id: number }>(
    `SELECT m.id FROM mlmbiz_closure c JOIN mlmbiz_members m ON m.id = c.descendant_id
     WHERE c.ancestor_id = ? AND ${leg ? "c.depth > 0 AND c.leg = ?" : "1 = 1 AND ? IS NULL"} AND m.child_count < ? AND m.program_id = ?
     ORDER BY c.depth, m.seq, m.id LIMIT 1`,
    [sponsor, leg, maxKids, programId],
  ))[0];
  return row?.id ?? null;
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
  const legs = structure === "binary" ? 2 : 3;
  let parent: number;
  let side: Side | null = null;
  // Leg capacity (structure.legWidth, default 1 per leg; "unlimited" = no limit) — a leg is full when it holds that many children.
  const caps = legCaps(plan);
  const capOf = (sd: Side) => caps[structure === "binary" ? (sd === "L" ? 0 : 1) : SIDES.indexOf(sd)] ?? 1;
  const sideCounts = async (p: number) => new Map((await q.q<{ side: Side; n: number }>("SELECT side, COUNT(*) AS n FROM mlmbiz_members WHERE program_id = ? AND parent_id = ? AND side IS NOT NULL GROUP BY side", [programId, p])).map((r) => [r.side, num(r.n)]));
  const hasRoom = async (p: number, sd: Side) => ((await sideCounts(p)).get(sd) ?? 0) < capOf(sd);
  const freeSide = async (p: number, prefer?: Side | null): Promise<Side | null> => {
    const used = await sideCounts(p);
    const order = SIDES.slice(0, legs === 2 ? 3 : 3).filter((sd) => !(structure === "binary" && sd === "M"));
    if (prefer) order.sort((x, y) => (x === prefer ? -1 : y === prefer ? 1 : 0));
    return order.find((sd) => (used.get(sd) ?? 0) < capOf(sd)) ?? null;
  };
  if (target) {
    const p = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE id = ? AND program_id = ? AND (parent_id IS NOT NULL OR is_root = 1)", [target.parentId, programId]))[0];
    if (!p) return { ok: false, error: "That spot isn't in the team." };
    const within = opts.anyParent || target.parentId === sponsor || (await q.q("SELECT 1 FROM mlmbiz_closure WHERE ancestor_id = ? AND descendant_id = ?", [sponsor, target.parentId])).length > 0;
    if (!within) return { ok: false, error: "You can only place people under yourself or your team." };
    parent = target.parentId;
    if (structure === "binary" || structure === "trinary") {
      side = target.side;
      if (!side || (structure === "binary" && side === "M")) return { ok: false, error: "Pick the left or right slot." };
      if (!(await hasRoom(parent, side))) return { ok: false, error: "That slot is taken." };
    } else if (structure === "matrix") {
      const c = (await q.q<{ n: number }>("SELECT child_count AS n FROM mlmbiz_members WHERE id = ?", [parent]))[0]!;
      if (num(c.n) >= matrixWidth(plan)) return { ok: false, error: "That row is full." };
    }
  } else if (structure === "binary" || structure === "trinary") {
    let want: Side | null = m.preferred_side && !(structure === "binary" && m.preferred_side === "M") ? m.preferred_side : null;
    if (!want) {
      const c = (await q.q<{ l: number; r: number }>("SELECT legs_l AS l, legs_r AS r FROM mlmbiz_members WHERE id = ?", [sponsor]))[0];
      want = num(c?.l) <= num(c?.r) ? "L" : "R";
    }
    if (plan.structure?.placement === "balance") { const c = (await q.q<{ l: number; r: number }>("SELECT legs_l AS l, legs_r AS r FROM mlmbiz_members WHERE id = ?", [sponsor]))[0]; want = num(c?.l) <= num(c?.r) ? "L" : "R"; }
    // The sponsor's own slot first; otherwise (extreme) straight down that side until a slot is free, or (breadth) the shallowest free parent inside that leg.
    if (await hasRoom(sponsor, want)) {
      parent = sponsor;
      side = want;
    } else if (plan.rules.placeBy !== "breadth") {
      // Left of left of left… (or right of right…): follow the chosen side down the chain until the first position with room.
      let cur = sponsor;
      for (let guard = 0; guard < 100000; guard++) {
        if (await hasRoom(cur, want)) break;
        const next = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND parent_id = ? AND side = ? ORDER BY seq LIMIT 1", [programId, cur, want]))[0];
        if (!next) break;
        cur = next.id;
      }
      parent = cur;
      side = want;
    } else {
      const total = Array.from({ length: legs }, (_, i) => caps[i] ?? 1).reduce((x, y) => x + y, 0);
      const f = await firstFree(q, programId, sponsor, Math.min(total, 1e9), want);
      if (f == null) return { ok: false, error: "No free slot on that side." };
      parent = f;
      side = await freeSide(f, want);
      if (!side) return { ok: false, error: "No free slot on that side." };
    }
    const maxDepth = plan.structure?.maxDepth;
    if (typeof maxDepth === "number") {
      const d = num((await q.q<{ n: number }>("SELECT COUNT(*) AS n FROM mlmbiz_closure WHERE descendant_id = ? AND depth > 0", [parent]))[0]?.n) + 1;
      if (d > maxDepth) return { ok: false, error: "The tree is at its maximum depth." };
    }
  } else if (structure === "matrix") {
    const f = await firstFree(q, programId, sponsor, matrixWidth(plan), null);
    if (f == null) return { ok: false, error: "The matrix is full." };
    parent = f;
  } else if (structure === "line") parent = (await q.q<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND (parent_id IS NOT NULL OR is_root = 1) ORDER BY seq DESC, id DESC LIMIT 1", [programId]))[0]?.id ?? root.id;
  else parent = sponsor;

  const seq = num((await q.q<{ s: number }>("SELECT COALESCE(MAX(seq), 0) + 1 AS s FROM mlmbiz_members WHERE program_id = ?", [programId]))[0]?.s);
  await q.x("UPDATE mlmbiz_members SET parent_id = ?, side = ?, seq = ?, status = 'active', placed_at = NOW() WHERE id = ?", [parent, side, seq, memberId]);
  await q.x("UPDATE mlmbiz_members SET child_count = child_count + 1 WHERE id = ?", [parent]);
  await q.x("INSERT INTO mlmbiz_closure (ancestor_id, descendant_id, depth, leg) SELECT ancestor_id, ?, depth + 1, COALESCE(leg, ?) FROM mlmbiz_closure WHERE descendant_id = ?", [memberId, side, parent]);
  await q.x("INSERT IGNORE INTO mlmbiz_closure (ancestor_id, descendant_id, depth, leg) VALUES (?, ?, 0, NULL)", [memberId, memberId]);
  // Counters: team size per leg for every ancestor; directs (+ leg) for the sponsor.
  await q.x("UPDATE mlmbiz_members a JOIN mlmbiz_closure c ON c.ancestor_id = a.id AND c.descendant_id = ? AND c.depth > 0 SET a.legs_l = a.legs_l + (c.leg = 'L'), a.legs_m = a.legs_m + (c.leg = 'M'), a.legs_r = a.legs_r + (c.leg = 'R')", [memberId]);
  const sp = (await q.q<{ directs: number }>("SELECT directs FROM mlmbiz_members WHERE id = ?", [sponsor]))[0];
  await q.x("UPDATE mlmbiz_members SET direct_idx = ? WHERE id = ?", [num(sp?.directs) + 1, memberId]);
  const link = (await q.q<{ leg: Side | null }>("SELECT leg FROM mlmbiz_closure WHERE ancestor_id = ? AND descendant_id = ?", [sponsor, memberId]))[0];
  await q.x("UPDATE mlmbiz_members SET directs = directs + 1, directs_l = directs_l + ?, directs_m = directs_m + ?, directs_r = directs_r + ? WHERE id = ?", [link?.leg === "L" ? 1 : 0, link?.leg === "M" ? 1 : 0, link?.leg === "R" ? 1 : 0, sponsor]);
  await q.x("INSERT IGNORE INTO mlmbiz_volume (member_id, program_id) VALUES (?, ?)", [memberId, programId]);
  await q.x("INSERT IGNORE INTO mlmbiz_wallets (member_id, program_id) VALUES (?, ?)", [memberId, programId]);
  // Orders paid while waiting are applied now, in order.
  const pending = await q.q<{ id: number }>("SELECT id FROM mlmbiz_orders WHERE member_id = ? AND payment_status = 'paid' AND commission_run_at IS NULL ORDER BY id", [memberId]);
  for (const o of pending) await processOrder(q, o.id);
  return { ok: true };
}
