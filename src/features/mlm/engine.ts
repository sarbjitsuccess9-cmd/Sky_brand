import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { loadPlan } from "./plan";
import { firstPairFactor, paysSpill, r2, stepLegs } from "./payout";
import { stateCode, stateFromCity } from "./states";

// MLM engine: placement in the binary tree and the commission run. Tables: db/migrations/051_mlm.sql.
// All writes go through here (pages and staff actions call these functions) so the rules live in one place.

type Conn = PoolConnection;
const num = (v: unknown) => Number(v ?? 0) || 0;

type MemberRow = { id: number; user_id: string; sponsor_id: string | null; position_id: string | null; city: string | null; state: string | null };

/** Deepest free slot on `side`, walking straight down that side from `startId` (spillover to the outer edge). */
async function outerSlot(startId: number, side: "L" | "R", conn: Conn): Promise<number> {
  let cur = startId;
  for (let i = 0; i < 100_000; i++) {
    const child = await one<{ member_id: number }>("SELECT member_id FROM mlm_nodes WHERE parent_member_id = ? AND position = ? FOR UPDATE", [cur, side], conn);
    if (!child) return cur;
    cur = child.member_id;
  }
  throw new Error("MLM tree too deep");
}

export async function insertNode(
  conn: Conn,
  n: { memberId: number; sponsorId: number | null; parentId: number | null; side: "L" | "R" | null; state: string | null; city: string | null },
) {
  const parent = n.parentId ? await one<{ depth: number }>("SELECT depth FROM mlm_nodes WHERE member_id = ?", [n.parentId], conn) : null;
  await exec(
    `INSERT INTO mlm_nodes (member_id, sponsor_member_id, parent_member_id, position, depth, state, city, joined_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
    [n.memberId, n.sponsorId, n.parentId, n.side, parent ? parent.depth + 1 : 0, n.state, n.city],
    conn,
  );
  if (n.parentId) {
    // Every ancestor of the parent is an ancestor of the new member, on the same leg as the parent (or `side` under the parent itself).
    await exec(
      `INSERT INTO mlm_closure (ancestor_id, descendant_id, depth, leg)
       SELECT ancestor_id, ?, depth + 1, COALESCE(leg, ?) FROM mlm_closure WHERE descendant_id = ?`,
      [n.memberId, n.side, n.parentId],
      conn,
    );
  }
  await exec("INSERT INTO mlm_closure (ancestor_id, descendant_id, depth, leg) VALUES (?, ?, 0, NULL)", [n.memberId, n.memberId], conn);
  await exec("INSERT IGNORE INTO mlm_leg_volume (member_id) VALUES (?)", [n.memberId], conn);
  await exec("INSERT IGNORE INTO mlm_wallets (member_id) VALUES (?)", [n.memberId], conn);
}

/**
 * Makes sure a member has a place in the tree (new sign-ups and members who joined through the PHP system).
 * Under their sponsor on their preferred side (outermost free slot); no sponsor → under the root on the lighter
 * side; empty network → they become the root.
 */
export async function ensureNode(memberId: number, conn?: Conn, guard = 0, opts: { deferIfManual?: boolean } = {}): Promise<void> {
  const run = async (c: Conn) => {
    if (await one("SELECT member_id FROM mlm_nodes WHERE member_id = ?", [memberId], c)) return;
    const m = await one<MemberRow>("SELECT id, user_id, sponsor_id, position_id, city, state FROM m_vendor_list WHERE id = ?", [memberId], c);
    if (!m) throw new Error(`m_vendor_list ${memberId} not found`);
    const state = stateCode(m.state) ?? stateFromCity(m.city);
    const sponsor = m.sponsor_id ? await one<{ id: number }>("SELECT id FROM m_vendor_list WHERE user_id = ? AND id <> ?", [m.sponsor_id, memberId], c) : null;
    if (sponsor && guard < 50) await ensureNode(sponsor.id, c, guard + 1);
    // Manual placement: the sponsor drags this member into a seat (placeWaitingMember). Auto-place only at their first paid order.
    if (sponsor && opts.deferIfManual && (await loadPlan(c)).placement === "manual") return;
    const side: "L" | "R" = m.position_id === "right" ? "R" : "L";
    if (sponsor) {
      const parent = await outerSlot(sponsor.id, side, c);
      return insertNode(c, { memberId, sponsorId: sponsor.id, parentId: parent, side, state, city: m.city });
    }
    const root = await one<{ member_id: number }>("SELECT member_id FROM mlm_nodes WHERE parent_member_id IS NULL ORDER BY joined_at, member_id LIMIT 1", [], c);
    if (!root) return insertNode(c, { memberId, sponsorId: null, parentId: null, side: null, state, city: m.city });
    const counts = await one<{ l: number; r: number }>(
      "SELECT SUM(leg = 'L') AS l, SUM(leg = 'R') AS r FROM mlm_closure WHERE ancestor_id = ? AND depth > 0",
      [root.member_id],
      c,
    );
    const lighter: "L" | "R" = num(counts?.l) <= num(counts?.r) ? "L" : "R";
    const parent = await outerSlot(root.member_id, lighter, c);
    return insertNode(c, { memberId, sponsorId: root.member_id, parentId: parent, side: lighter, state, city: m.city });
  };
  if (conn) return run(conn);
  try {
    await transaction(run);
  } catch (e) {
    // Two joins raced for the same slot (uq_slot) — try once more with the tree as it is now.
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") await transaction(run);
    else throw e;
  }
}

/** True once anybody is placed — from then on a sponsor ID is required to join. */
export async function networkHasMembers(): Promise<boolean> {
  return Boolean(await one("SELECT member_id FROM mlm_nodes LIMIT 1"));
}

async function walletMove(
  conn: Conn,
  e: { memberId: number; amount: number; kind: "match_payout" | "direct_bonus" | "spill_income" | "withdrawal" | "withdrawal_refund" | "adjustment"; orderId?: number | null; sourceMemberId?: number | null; note?: string | null; by?: number | null },
) {
  await exec("INSERT IGNORE INTO mlm_wallets (member_id) VALUES (?)", [e.memberId], conn);
  const earned = e.kind === "match_payout" || e.kind === "direct_bonus" || e.kind === "spill_income" || (e.kind === "adjustment" && e.amount > 0) ? e.amount : 0;
  await exec("UPDATE mlm_wallets SET balance = balance + ?, total_earned = total_earned + ? WHERE member_id = ?", [e.amount, earned, e.memberId], conn);
  await exec(
    "INSERT INTO mlm_ledger (member_id, kind, leg, amount, source_order_id, source_member_id, note, created_by) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)",
    [e.memberId, e.kind, e.amount, e.orderId ?? null, e.sourceMemberId ?? null, e.note ?? null, e.by ?? null],
    conn,
  );
}

/**
 * Spill income for `earnerId`: for each of their recruits AFTER their first N directs (plan.spill_after_directs, by sign-up order),
 * the spill amount of the recruit's first counted order — paid once, and only when the earner's first pair exists.
 * Called for the buyer's sponsor after every order and for every upline whose first pair just formed (releases earlier spill).
 */
async function settleSpill(conn: Conn, earnerId: number, plan: Awaited<ReturnType<typeof loadPlan>>): Promise<number> {
  if (!plan.spill_eligible) return 0;
  const v = await one<{ first_pair_done: number }>("SELECT first_pair_done FROM mlm_leg_volume WHERE member_id = ?", [earnerId], conn);
  if (!v || !num(v.first_pair_done)) return 0;
  const recruits = await query<{ id: number; order_id: number | null; spill: string | null }>(
    `SELECT m.id,
            (SELECT MIN(r.order_id) FROM mlm_order_runs r WHERE r.member_id = m.id AND r.counted = 1) AS order_id,
            (SELECT r.spill_total FROM mlm_order_runs r WHERE r.member_id = m.id AND r.counted = 1 ORDER BY r.order_id LIMIT 1) AS spill
     FROM m_vendor_list m JOIN m_vendor_list s ON s.id = ? WHERE m.sponsor_id = s.user_id AND m.id <> s.id
     ORDER BY m.registration_date, m.id`,
    [earnerId],
    conn,
  );
  let paid = 0;
  for (let i = 0; i < recruits.length; i++) {
    const r = recruits[i]!;
    const amount = num(r.spill);
    if (!paysSpill(i + 1, plan.spill_after_directs) || !r.order_id || amount <= 0) continue;
    if (await one("SELECT 1 FROM mlm_ledger WHERE member_id = ? AND kind = 'spill_income' AND source_order_id = ?", [earnerId, r.order_id], conn)) continue;
    await walletMove(conn, { memberId: earnerId, amount, kind: "spill_income", orderId: r.order_id, sourceMemberId: r.id, note: `Spill income — direct #${i + 1}` });
    paid += amount;
  }
  return r2(paid);
}

/**
 * Commission for one order, exactly once (guarded by mlm_order_runs). Safe to call from payment success, staff confirmation or a retry.
 * Money legs + direct + spill, see payout.ts. Personal ("buy for myself") orders are recorded with counted = 0 and pay nothing unless
 * the plan says personal_counts.
 */
export async function runOrderCommission(orderId: number): Promise<{ ok: boolean; message: string }> {
  return transaction(async (conn) => {
    const mo = await one<{ member_id: number; kind: string; purpose: string }>("SELECT member_id, kind, purpose FROM mlm_orders WHERE order_id = ?", [orderId], conn);
    if (!mo) return { ok: false, message: "Not an MLM order." };
    const plan = await loadPlan(conn);
    const counted = mo.kind === "mlm" && (mo.purpose !== "personal" || plan.personal_counts);
    const t = await one<{ bv: string; d: string; sp: string; joining: number | null }>(
      `SELECT COALESCE(SUM(COALESCE(pc.mlm_binary_value, pc.mlm_commission, 0) * oi.quantity), 0) AS bv,
              COALESCE(SUM(COALESCE(pc.mlm_direct_income, pc.mlm_direct_bonus, 0) * oi.quantity), 0) AS d,
              COALESCE(SUM(COALESCE(pc.mlm_spill_income, 0) * oi.quantity), 0) AS sp,
              MAX(IF(pc.is_joining_pack = 1, oi.product_id, NULL)) AS joining
       FROM order_items oi
       JOIN sky_product_channels pc ON pc.product_id = oi.product_id AND pc.channel = 'mlm_special' AND pc.approved = 1
       WHERE oi.order_id = ?`,
      [orderId],
      conn,
    );
    const bv = counted ? r2(num(t?.bv)) : 0;
    const direct = counted ? r2(num(t?.d)) : 0;
    const spillWorth = counted ? r2(num(t?.sp)) : 0;
    try {
      await exec(
        "INSERT INTO mlm_order_runs (order_id, member_id, counted, commission_total, direct_bonus_total, spill_total) VALUES (?, ?, ?, ?, ?, ?)",
        [orderId, mo.member_id, counted ? 1 : 0, bv, direct, spillWorth],
        conn,
      );
    } catch (e) {
      if ((e as { code?: string }).code === "ER_DUP_ENTRY") return { ok: true, message: "Commission was already handled for this order." };
      throw e;
    }
    if (!counted) return { ok: true, message: "Personal purchase recorded — it adds no team volume or commission." };

    await ensureNode(mo.member_id, conn);
    if (t?.joining) await exec("UPDATE mlm_nodes SET joined_via_product_id = COALESCE(joined_via_product_id, ?) WHERE member_id = ?", [t.joining, mo.member_id], conn);
    const firstOrder = !(await one("SELECT 1 FROM mlm_order_runs WHERE member_id = ? AND counted = 1 AND order_id <> ? LIMIT 1", [mo.member_id, orderId], conn));
    const factor = firstPairFactor(plan.first_pair_ratio);

    let credited = 0;
    let pairTotal = 0;
    const formed: number[] = [];
    if (bv > 0) {
      const ancestors = await query<{ ancestor_id: number; leg: "L" | "R" }>("SELECT ancestor_id, leg FROM mlm_closure WHERE descendant_id = ? AND depth > 0 ORDER BY depth", [mo.member_id], conn);
      for (const a of ancestors) {
        await exec("INSERT IGNORE INTO mlm_leg_volume (member_id) VALUES (?)", [a.ancestor_id], conn);
        const v = await one<{ left_carry: string; right_carry: string; first_pair_done: number }>("SELECT left_carry, right_carry, first_pair_done FROM mlm_leg_volume WHERE member_id = ? FOR UPDATE", [a.ancestor_id], conn);
        const step = stepLegs({ left: num(v?.left_carry), right: num(v?.right_carry), firstPair: Boolean(num(v?.first_pair_done)) }, a.leg, bv, factor, plan.pay_on);
        let pair = step.pair;
        let carry = { left: step.state.left, right: step.state.right };
        if (plan.daily_cap != null && pair > 0) {
          const paid = await one<{ s: string }>("SELECT COALESCE(SUM(amount), 0) AS s FROM mlm_ledger WHERE member_id = ? AND kind = 'match_payout' AND created_at >= CURDATE()", [a.ancestor_id], conn);
          const room = Math.max(0, r2(plan.daily_cap - num(paid?.s)));
          if (pair > room) {
            const excess = r2(pair - room);
            pair = room;
            if (plan.cap_rule === "carry") carry = { left: r2(carry.left + excess), right: r2(carry.right + excess) }; // keep for tomorrow; "flush" drops it
          }
        }
        await exec(
          `UPDATE mlm_leg_volume SET left_total = left_total + ?, right_total = right_total + ?, left_carry = ?, right_carry = ?, matched_total = matched_total + ?,
             first_pair_done = ?, first_pair_at = IF(? = 1 AND first_pair_at IS NULL, NOW(), first_pair_at) WHERE member_id = ?`,
          [a.leg === "L" ? bv : 0, a.leg === "R" ? bv : 0, carry.left, carry.right, pair, step.state.firstPair ? 1 : 0, step.formedFirst ? 1 : 0, a.ancestor_id],
          conn,
        );
        await exec(
          "INSERT INTO mlm_ledger (member_id, kind, leg, amount, source_order_id, source_member_id, note) VALUES (?, 'leg_credit', ?, ?, ?, ?, ?)",
          [a.ancestor_id, a.leg, bv, orderId, mo.member_id, `${a.leg === "L" ? "Left" : "Right"} leg +₹${bv}`],
          conn,
        );
        if (pair > 0)
          await walletMove(conn, { memberId: a.ancestor_id, amount: pair, kind: "match_payout", orderId, sourceMemberId: mo.member_id, note: step.formedFirst ? `First pair (${plan.first_pair_ratio}) ₹${pair}` : `1:1 match ₹${pair}` });
        if (step.formedFirst) formed.push(a.ancestor_id);
        pairTotal += pair;
        credited++;
      }
    }
    const node = await one<{ sponsor_member_id: number | null }>("SELECT sponsor_member_id FROM mlm_nodes WHERE member_id = ?", [mo.member_id], conn);
    const sponsor = node?.sponsor_member_id ?? null;
    if (sponsor && firstOrder && direct > 0 && plan.direct_eligible)
      await walletMove(conn, { memberId: sponsor, amount: direct, kind: "direct_bonus", orderId, sourceMemberId: mo.member_id, note: "Direct income" });
    let spill = 0;
    for (const id of new Set([...(sponsor ? [sponsor] : []), ...formed])) spill += await settleSpill(conn, id, plan);
    await exec("UPDATE mlm_order_runs SET ancestors_credited = ?, pair_total = ? WHERE order_id = ?", [credited, r2(pairTotal), orderId], conn);
    return { ok: true, message: `₹${bv} added to ${credited} uplines' legs (₹${r2(pairTotal)} matched)${direct && firstOrder ? `, direct ₹${direct}` : ""}${spill ? `, spill ₹${spill}` : ""}.` };
  });
}

/** Holds the amount immediately (balance − amount); a rejection gives it back. */
export async function holdWithdrawal(memberId: number, amount: number, bankSnapshot: string): Promise<number> {
  return transaction(async (conn) => {
    await exec("INSERT IGNORE INTO mlm_wallets (member_id) VALUES (?)", [memberId], conn);
    const w = await one<{ balance: string }>("SELECT balance FROM mlm_wallets WHERE member_id = ? FOR UPDATE", [memberId], conn);
    if (num(w?.balance) < amount) throw new Error("INSUFFICIENT");
    const { insertId } = await exec("INSERT INTO mlm_withdrawals (member_id, amount, bank_snapshot) VALUES (?, ?, ?)", [memberId, amount, bankSnapshot], conn);
    await walletMove(conn, { memberId, amount: -amount, kind: "withdrawal", note: `Withdrawal #${insertId} requested` });
    return insertId;
  });
}

export async function settleWithdrawal(id: number, status: "approved" | "paid" | "rejected", staffId: number, reference?: string | null, note?: string | null): Promise<string> {
  return transaction(async (conn) => {
    const w = await one<{ member_id: number; amount: string; status: string }>("SELECT member_id, amount, status FROM mlm_withdrawals WHERE id = ? FOR UPDATE", [id], conn);
    if (!w) return "Withdrawal not found.";
    if (w.status === "paid" || w.status === "rejected") return `Already ${w.status}.`;
    await exec("UPDATE mlm_withdrawals SET status = ?, reference = COALESCE(?, reference), note = COALESCE(?, note), processed_by = ?, processed_at = NOW() WHERE id = ?", [status, reference || null, note || null, staffId, id], conn);
    if (status === "paid") await exec("UPDATE mlm_wallets SET withdrawn = withdrawn + ? WHERE member_id = ?", [num(w.amount), w.member_id], conn);
    if (status === "rejected") await walletMove(conn, { memberId: w.member_id, amount: num(w.amount), kind: "withdrawal_refund", note: `Withdrawal #${id} rejected${note ? `: ${note}` : ""}`, by: staffId });
    return `Withdrawal #${id} ${status}.`;
  });
}

export async function adjustWallet(memberId: number, amount: number, note: string, staffId: number) {
  await transaction(async (conn) => walletMove(conn, { memberId, amount, kind: "adjustment", note, by: staffId }));
}

/** Sponsor places a waiting direct into a free seat of their own network (drag-and-drop in /network/tree). All checks are server-side. */
export async function placeWaitingMember(viewerId: number, memberId: number, parentId: number, side: "L" | "R"): Promise<{ ok: boolean; message: string }> {
  const run = () =>
    transaction(async (conn) => {
      const viewer = await one<{ user_id: string }>("SELECT user_id FROM m_vendor_list WHERE id = ?", [viewerId], conn);
      if (!viewer) return { ok: false, message: "Member not found." };
      const m = await one<MemberRow>("SELECT id, user_id, sponsor_id, position_id, city, state FROM m_vendor_list WHERE id = ? AND sponsor_id = ? AND id <> ?", [memberId, viewer.user_id, viewerId], conn);
      if (!m) return { ok: false, message: "That person didn't join with your referral ID." };
      if (await one("SELECT 1 FROM mlm_nodes WHERE member_id = ?", [memberId], conn)) return { ok: false, message: "They are already placed." };
      if (!(await one("SELECT 1 FROM mlm_closure WHERE ancestor_id = ? AND descendant_id = ?", [viewerId, parentId], conn))) return { ok: false, message: "That seat isn't in your network." };
      if (await one("SELECT member_id FROM mlm_nodes WHERE parent_member_id = ? AND position = ? FOR UPDATE", [parentId, side], conn)) return { ok: false, message: "That seat was just taken — pick another." };
      await insertNode(conn, { memberId, sponsorId: viewerId, parentId, side, state: stateCode(m.state) ?? stateFromCity(m.city), city: m.city });
      return { ok: true, message: `${side === "L" ? "Left" : "Right"} seat filled.` };
    });
  try {
    return await run();
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return { ok: false, message: "That seat was just taken — pick another." };
    throw e;
  }
}
