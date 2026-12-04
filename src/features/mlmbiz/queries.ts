import "server-only";
import { one, query } from "@/lib/db";
import { CHANNEL_JOIN, channelWhere, SELLER_JOINS, SELLER_LIVE_SQL, SELLER_NAME_SQL } from "@/features/catalog/channels";
import { parsePlan } from "./engine/persist";
import type { Template } from "./engine/templates";
import { TEMPLATES } from "./engine/templates";
import type { Plan } from "./engine/types";

export type Program = {
  id: number; eb_vendor_id: number; slug: string; name: string; tagline: string | null; goal: string; status: "draft" | "awaiting_payment" | "pending_review" | "live" | "paused" | "closed";
  builder_step: number; template_slug: string | null; plan_json: string | null; member_capacity: number; pv_ratio: number; min_withdraw: number; features: string | null;
  compliance_ack: number; live_at: string | null; staff_note: string | null; created_at: string;
};
export const planOf = (p: Pick<Program, "plan_json"> | null): Plan | null => parsePlan(p?.plan_json);

export const getProgram = (uid: number) => one<Program>("SELECT * FROM mlmbiz_programs WHERE eb_vendor_id = ? ORDER BY id DESC LIMIT 1", [uid]);
export const getProgramBySlug = (slug: string) => one<Program>("SELECT * FROM mlmbiz_programs WHERE slug = ?", [slug]);
export const getProgramById = (id: number) => one<Program>("SELECT * FROM mlmbiz_programs WHERE id = ?", [id]);

/** Gallery from the DB (staff can edit rows); falls back to the built-in list. */
export async function listTemplates(): Promise<Template[]> {
  const rows = await query<{ slug: string; name: string; family: Template["family"]; goal: Template["goal"]; summary: string; plan_json: string }>("SELECT slug, name, family, goal, summary, plan_json FROM mlmbiz_plan_templates WHERE is_active = 1 ORDER BY sort_order, id");
  const out = rows.map((r) => ({ slug: r.slug, name: r.name, family: r.family, goal: r.goal, summary: r.summary, plan: parsePlan(r.plan_json) })).filter((r): r is Template => !!r.plan);
  return out.length ? out : TEMPLATES;
}

export type OwnProduct = { id: number; name: string; price: number; image_path: string | null; selected: number };
export const listOwnProducts = (uid: number, programId: number | null) =>
  query<OwnProduct>(
    `SELECT p.id, p.name, CAST(p.price AS DECIMAL(12,2)) AS price, p.image_path, (mp.id IS NOT NULL AND mp.is_active = 1) AS selected
     FROM product_list p LEFT JOIN mlmbiz_products mp ON mp.product_id = p.id AND mp.program_id = ?
     WHERE p.eb_vendor_id = ? AND p.delete_flag = 0 ORDER BY p.id DESC LIMIT 100`,
    [programId ?? 0, uid],
  );

export type B2BProduct = { id: number; name: string; price: number; image_path: string | null; moq: number; seller: string; added: number };
export const listB2BProducts = (uid: number, programId: number) =>
  query<B2BProduct>(
    `SELECT p.id, p.name, CAST(p.price AS DECIMAL(12,2)) AS price, p.image_path, COALESCE(pc.moq, 1) AS moq, ${SELLER_NAME_SQL} AS seller, (mp.id IS NOT NULL AND mp.is_active = 1) AS added
     FROM product_list p ${CHANNEL_JOIN} ${SELLER_JOINS}
     LEFT JOIN mlmbiz_products mp ON mp.product_id = p.id AND mp.program_id = ?
     WHERE p.delete_flag = 0 AND p.status = 1 AND ${channelWhere("mlm_repurchase")} AND ${SELLER_LIVE_SQL} AND (p.eb_vendor_id IS NULL OR p.eb_vendor_id <> ?)
     ORDER BY p.id DESC LIMIT 60`,
    [programId, uid],
  );

export type ProgramProduct = { id: number; product_id: number; source: "own" | "b2b"; sell_price: number; pv: number; moq: number; is_active: number; name: string; image_path: string | null; seller: string | null };
export const listProgramProducts = (programId: number, onlyActive = false) =>
  query<ProgramProduct>(
    `SELECT mp.id, mp.product_id, mp.source, mp.sell_price, mp.pv, mp.moq, mp.is_active, p.name, p.image_path, IF(mp.source = 'b2b', ${SELLER_NAME_SQL}, NULL) AS seller
     FROM mlmbiz_products mp JOIN product_list p ON p.id = mp.product_id ${SELLER_JOINS}
     WHERE mp.program_id = ? ${onlyActive ? "AND mp.is_active = 1" : ""} ORDER BY mp.source, mp.sort_order, mp.id`,
    [programId],
  );

export type Bill = { id: number; program_id: number; tier: string; line_items: string; raw_total: number; subtotal: number; gst_percent: number; gst: number; total: number; status: string; payment_id: number | null; paid_at: string | null; created_at: string };
export const latestBill = (programId: number) => one<Bill>("SELECT * FROM mlmbiz_bills WHERE program_id = ? AND status <> 'cancelled' ORDER BY id DESC LIMIT 1", [programId]);

export type MemberRow = { id: number; code: string; is_root: number; name: string; email: string; mobile: string | null; state: string | null; city: string | null; sponsor_id: number | null; parent_id: number | null; side: "L" | "M" | "R" | null; status: string; rank_no: number; pv_cycle: number; pv_total: number; joined_at: string; balance: number; total_earned: number; left_carry: number; right_carry: number; mid_carry: number; left_total: number; right_total: number; matched_total: number };
export const listMembers = (programId: number) =>
  query<MemberRow>(
    `SELECT m.id, m.code, m.is_root, m.name, m.email, m.mobile, m.state, m.city, m.sponsor_id, m.parent_id, m.side, m.status, m.rank_no, m.pv_cycle, m.pv_total, m.joined_at,
            COALESCE(w.balance, 0) AS balance, COALESCE(w.total_earned, 0) AS total_earned, COALESCE(v.left_carry, 0) AS left_carry, COALESCE(v.right_carry, 0) AS right_carry, COALESCE(v.mid_carry, 0) AS mid_carry,
            COALESCE(v.left_total, 0) AS left_total, COALESCE(v.right_total, 0) AS right_total, COALESCE(v.matched_total, 0) AS matched_total
     FROM mlmbiz_members m LEFT JOIN mlmbiz_wallets w ON w.member_id = m.id LEFT JOIN mlmbiz_volume v ON v.member_id = m.id
     WHERE m.program_id = ? ORDER BY m.is_root DESC, m.seq, m.id LIMIT 3000`,
    [programId],
  );

export type OrderRow = { id: number; member_id: number; member_name: string; code: string; items: string; amount: number; pv: number; is_repurchase: number; payment_method: string; payment_status: string; status: string; ship_to: string | null; commission_total: number; commission_run_at: string | null; created_at: string };
export const listOrders = (programId: number, memberId?: number, limit = 100) =>
  query<OrderRow>(
    `SELECT o.id, o.member_id, m.name AS member_name, o.code, o.items, o.amount, o.pv, o.is_repurchase, o.payment_method, o.payment_status, o.status, o.ship_to, o.commission_total, o.commission_run_at, o.created_at
     FROM mlmbiz_orders o JOIN mlmbiz_members m ON m.id = o.member_id WHERE o.program_id = ? ${memberId ? "AND o.member_id = ?" : ""} ORDER BY o.id DESC LIMIT ${Math.min(500, limit)}`,
    memberId ? [programId, memberId] : [programId],
  );

export type WithdrawalRow = { id: number; member_id: number; member_name: string; amount: number; status: string; bank_snapshot: string | null; reference: string | null; note: string | null; requested_at: string };
export const listWithdrawals = (programId: number, memberId?: number) =>
  query<WithdrawalRow>(
    `SELECT w.id, w.member_id, m.name AS member_name, w.amount, w.status, w.bank_snapshot, w.reference, w.note, w.requested_at
     FROM mlmbiz_withdrawals w JOIN mlmbiz_members m ON m.id = w.member_id WHERE w.program_id = ? ${memberId ? "AND w.member_id = ?" : ""} ORDER BY w.id DESC LIMIT 200`,
    memberId ? [programId, memberId] : [programId],
  );

export async function programStats(programId: number) {
  const r = await one<{ members: number; waiting: number; sales: number; orders: number; paid_out: number; pending_wd: number; wallet: number }>(
    `SELECT (SELECT COUNT(*) FROM mlmbiz_members WHERE program_id = ? AND is_root = 0) AS members,
            (SELECT COUNT(*) FROM mlmbiz_members WHERE program_id = ? AND is_root = 0 AND status = 'waiting') AS waiting,
            (SELECT COALESCE(SUM(amount), 0) FROM mlmbiz_orders WHERE program_id = ? AND payment_status = 'paid') AS sales,
            (SELECT COUNT(*) FROM mlmbiz_orders WHERE program_id = ?) AS orders,
            (SELECT COALESCE(SUM(amount), 0) FROM mlmbiz_ledger WHERE program_id = ? AND amount > 0 AND component IS NOT NULL AND kind NOT IN ('withdrawal_refund','adjustment')) AS paid_out,
            (SELECT COUNT(*) FROM mlmbiz_withdrawals WHERE program_id = ? AND status IN ('pending','approved')) AS pending_wd,
            (SELECT COALESCE(SUM(balance), 0) FROM mlmbiz_wallets WHERE program_id = ?) AS wallet`,
    Array(7).fill(programId),
  );
  return r!;
}

export type LedgerRow = { id: number; kind: string; amount: number; note: string | null; created_at: string };
export const memberLedger = (memberId: number, limit = 40) =>
  query<LedgerRow>("SELECT id, kind, amount, note, created_at FROM mlmbiz_ledger WHERE member_id = ? AND amount <> 0 ORDER BY id DESC LIMIT " + Math.min(200, limit), [memberId]);

export type OfferRow = { id: number; code: string; kind: "joining_pack" | "subscription" | "product" | "free_join"; name: string; price: number; pv: number; cycle: string | null; min_amount: number | null; payouts_json: string | null };
/** Offers members can buy (joining packs, subscriptions, products). Free-join offers are signup-only and not listed. */
export const listOffers = (programId: number, forShop = true) =>
  query<OfferRow>(`SELECT id, code, kind, name, price, pv, cycle, min_amount, payouts_json FROM mlmbiz_offers WHERE program_id = ? AND is_active = 1 ${forShop ? "AND kind <> 'free_join'" : ""} ORDER BY sort_order, id`, [programId]);
