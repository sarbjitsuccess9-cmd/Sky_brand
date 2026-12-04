import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { applyLegCredit } from "./matching";
import { loadPlan } from "./plan";
import { stateCode, stateFromCity } from "./states";

// MLM engine: placement in the binary tree and the commission run. Tables: db/migrations/051_mlm.sql.
// All writes go through here (pages and staff actions call these functions) so the rules live in one place.

type Conn = PoolConnection;
const r2 = (n: number) => Math.round(n * 100) / 100;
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
  e: { memberId: number; amount: number; kind: "match_payout" | "direct_bonus" | "withdrawal" | "withdrawal_refund" | "adjustment"; orderId?: number | null; sourceMemberId?: number | null; note?: string | null; by?: number | null },
) {
  await exec("INSERT IGNORE INTO mlm_wallets (member_id) VALUES (?)", [e.memberId], conn);
  const earned = e.kind === "match_payout" || e.kind === "direct_bonus" || (e.kind === "adjustment" && e.amount > 0) ? e.amount : 0;
  await exec("UPDATE mlm_wallets SET balance = balance + ?, total_earned = total_earned + ? WHERE member_id = ?", [e.amount, earned, e.memberId], conn);
  await exec(
    "INSERT INTO mlm_ledger (member_id, kind, leg, amount, source_order_id, source_member_id, note, created_by) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)",
    [e.memberId, e.kind, e.amount, e.orderId ?? null, e.sourceMemberId ?? null, e.note ?? null, e.by ?? null],
    conn,
  );
}

/** Commission for one order, exactly once. Safe to call from payment success, staff confirmation, or a retry. */
export async function runOrderCommission(orderId: number): Promise<{ ok: boolean; message: string }> {
  return transaction(async (conn) => {
    const mo = await one<{ member_id: number }>("SELECT member_id FROM mlm_orders WHERE order_id = ?", [orderId], conn);
    if (!mo) return { ok: false, message: "Not an MLM order." };
    const totals = await one<{ c: string; b: string; joining: number | null }>(
      `SELECT COALESCE(SUM(pc.mlm_commission * oi.quantity), 0) AS c,
              COALESCE(SUM(COALESCE(pc.mlm_direct_bonus, 0) * oi.quantity), 0) AS b,
              MAX(IF(pc.is_joining_pack = 1, oi.product_id, NULL)) AS joining
       FROM order_items oi
       JOIN sky_product_channels pc ON pc.product_id = oi.product_id AND pc.channel = 'mlm_special' AND pc.approved = 1
       WHERE oi.order_id = ?`,
      [orderId],
      conn,
    );
    const commission = r2(num(totals?.c));
    const bonus = r2(num(totals?.b));
    try {
      await exec("INSERT INTO mlm_order_runs (order_id, member_id, commission_total, direct_bonus_total) VALUES (?, ?, ?, ?)", [orderId, mo.member_id, commission, bonus], conn);
    } catch (e) {
      if ((e as { code?: string }).code === "ER_DUP_ENTRY") return { ok: true, message: "Commission was already paid for this order." };
      throw e;
    }
    await ensureNode(mo.member_id, conn);
    const plan = await loadPlan(conn);
    if (totals?.joining) await exec("UPDATE mlm_nodes SET joined_via_product_id = COALESCE(joined_via_product_id, ?) WHERE member_id = ?", [totals.joining, mo.member_id], conn);

    let credited = 0;
    if (commission > 0) {
      const ancestors = await query<{ ancestor_id: number; leg: "L" | "R" }>(
        "SELECT ancestor_id, leg FROM mlm_closure WHERE descendant_id = ? AND depth > 0 ORDER BY depth",
        [mo.member_id],
        conn,
      );
      for (const a of ancestors) {
        if (!plan.spill_eligible) {
          // No spill income: this upline earns only from people their own team sponsored (the buyer's sponsor is the upline or below them).
          const own = await one(
            "SELECT 1 FROM mlm_closure WHERE ancestor_id = ? AND descendant_id = (SELECT sponsor_member_id FROM mlm_nodes WHERE member_id = ?)",
            [a.ancestor_id, mo.member_id],
            conn,
          );
          if (!own) continue;
        }
        await exec("INSERT IGNORE INTO mlm_leg_volume (member_id) VALUES (?)", [a.ancestor_id], conn);
        const v = await one<{ left_carry: string; right_carry: string }>("SELECT left_carry, right_carry FROM mlm_leg_volume WHERE member_id = ? FOR UPDATE", [a.ancestor_id], conn);
        let { carry, payout } = applyLegCredit({ left: num(v?.left_carry), right: num(v?.right_carry) }, a.leg, commission);
        if (plan.daily_cap != null && payout > 0) {
          const paid = await one<{ s: string }>("SELECT COALESCE(SUM(amount), 0) AS s FROM mlm_ledger WHERE member_id = ? AND kind = 'match_payout' AND created_at >= CURDATE()", [a.ancestor_id], conn);
          const room = Math.max(0, r2(plan.daily_cap - num(paid?.s)));
          if (payout > room) {
            const excess = r2(payout - room);
            payout = room;
            if (plan.cap_rule === "carry") carry = { left: r2(carry.left + excess), right: r2(carry.right + excess) }; // keep it for tomorrow; "flush" drops it
          }
        }
        await exec(
          `UPDATE mlm_leg_volume SET left_total = left_total + ?, right_total = right_total + ?, left_carry = ?, right_carry = ?,
             matched_total = matched_total + ? WHERE member_id = ?`,
          [a.leg === "L" ? commission : 0, a.leg === "R" ? commission : 0, carry.left, carry.right, payout, a.ancestor_id],
          conn,
        );
        await exec(
          "INSERT INTO mlm_ledger (member_id, kind, leg, amount, source_order_id, source_member_id, note) VALUES (?, 'leg_credit', ?, ?, ?, ?, ?)",
          [a.ancestor_id, a.leg, commission, orderId, mo.member_id, `${a.leg === "L" ? "Left" : "Right"} leg +₹${commission}`],
          conn,
        );
        if (payout > 0) await walletMove(conn, { memberId: a.ancestor_id, amount: payout, kind: "match_payout", orderId, sourceMemberId: mo.member_id, note: `1:1 match ₹${payout}` });
        credited++;
      }
    }
    if (bonus > 0 && plan.direct_eligible) {
      const node = await one<{ sponsor_member_id: number | null }>("SELECT sponsor_member_id FROM mlm_nodes WHERE member_id = ?", [mo.member_id], conn);
      if (node?.sponsor_member_id)
        await walletMove(conn, { memberId: node.sponsor_member_id, amount: bonus, kind: "direct_bonus", orderId, sourceMemberId: mo.member_id, note: "Direct referral bonus" });
    }
    await exec("UPDATE mlm_order_runs SET ancestors_credited = ? WHERE order_id = ?", [credited, orderId], conn);
    return { ok: true, message: commission || bonus ? `Commission ₹${commission} credited to ${credited} uplines${bonus ? `, bonus ₹${bonus} to the sponsor` : ""}.` : "No MLM commission on this order." };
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
