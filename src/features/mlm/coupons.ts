import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query } from "@/lib/db";
import { loadPlan } from "./plan";
import { r2 } from "./payout";

// MLM coupons (mlm_coupons / mlm_coupon_uses). Admin coupons work for every member; leader coupons only for the leader's own team.
export type Scope = "products" | "services" | "franchise";
export type CouponRow = {
  id: number; code: string; type: "percent" | "flat"; value: number; max_discount: number | null; min_order: number;
  valid_from: string | null; valid_to: string | null; usage_limit: number | null; per_member_limit: number; used_count: number;
  applies_to: string; issued_by: "admin" | "leader"; issuer_member_id: number | null; team_only: number; is_active: number; note: string | null;
};
export type CouponCheck = { ok: true; coupon: CouponRow; discount: number } | { ok: false; error: string };

const num = (v: unknown) => Number(v ?? 0) || 0;
const toRow = (r: Record<string, unknown>): CouponRow => ({
  id: num(r.id), code: String(r.code), type: r.type === "flat" ? "flat" : "percent", value: num(r.value), max_discount: r.max_discount == null ? null : num(r.max_discount),
  min_order: num(r.min_order), valid_from: (r.valid_from as string) ?? null, valid_to: (r.valid_to as string) ?? null, usage_limit: r.usage_limit == null ? null : num(r.usage_limit),
  per_member_limit: num(r.per_member_limit) || 1, used_count: num(r.used_count), applies_to: String(r.applies_to ?? ""), issued_by: r.issued_by === "leader" ? "leader" : "admin",
  issuer_member_id: r.issuer_member_id == null ? null : num(r.issuer_member_id), team_only: num(r.team_only), is_active: num(r.is_active), note: (r.note as string) ?? null,
});

/** Does this coupon apply to `memberId` buying `subtotal` of `scope`? Never trust the browser: call this on the server when the order is created. */
export async function checkCoupon(code: string, memberId: number, scope: Scope, subtotal: number, conn?: PoolConnection): Promise<CouponCheck> {
  const c = code.trim().toUpperCase();
  if (!c) return { ok: false, error: "Enter a coupon code." };
  const r = await one<Record<string, unknown>>("SELECT * FROM mlm_coupons WHERE code = ? AND is_active = 1", [c], conn);
  if (!r) return { ok: false, error: "That coupon isn't valid." };
  const cp = toRow(r);
  const today = new Date().toISOString().slice(0, 10);
  if (cp.valid_from && today < String(cp.valid_from).slice(0, 10)) return { ok: false, error: "That coupon hasn't started yet." };
  if (cp.valid_to && today > String(cp.valid_to).slice(0, 10)) return { ok: false, error: "That coupon has expired." };
  if (!cp.applies_to.split(",").includes(scope)) return { ok: false, error: `That coupon isn't for ${scope}.` };
  if (subtotal < cp.min_order) return { ok: false, error: `Spend at least ₹${cp.min_order} to use this coupon.` };
  if (cp.usage_limit != null && cp.used_count >= cp.usage_limit) return { ok: false, error: "That coupon has been fully used." };
  const mine = await one<{ n: number }>("SELECT COUNT(*) AS n FROM mlm_coupon_uses WHERE coupon_id = ? AND member_id = ?", [cp.id, memberId], conn);
  if (num(mine?.n) >= cp.per_member_limit) return { ok: false, error: "You've already used this coupon." };
  if (cp.team_only) {
    const inTeam = cp.issuer_member_id && (await one("SELECT 1 FROM mlm_closure WHERE ancestor_id = ? AND descendant_id = ? AND depth > 0", [cp.issuer_member_id, memberId], conn));
    if (!inTeam) return { ok: false, error: "That coupon is only for the leader's own team." };
  }
  let d = cp.type === "percent" ? (subtotal * cp.value) / 100 : cp.value;
  if (cp.max_discount != null) d = Math.min(d, cp.max_discount);
  d = r2(Math.min(d, subtotal));
  return d > 0 ? { ok: true, coupon: cp, discount: d } : { ok: false, error: "That coupon gives no discount here." };
}

/** Records the use (inside the order's transaction). `ref` is "order:12", "service:3" or "franchise:7". */
export async function redeemCoupon(conn: PoolConnection, couponId: number, memberId: number, ref: string, discount: number) {
  await exec("INSERT INTO mlm_coupon_uses (coupon_id, member_id, ref, discount) VALUES (?, ?, ?, ?)", [couponId, memberId, ref, discount], conn);
  await exec("UPDATE mlm_coupons SET used_count = used_count + 1 WHERE id = ?", [couponId], conn);
}

/* ── Leader coupons ────────────────────────────────────────────────────────────────────────────────────────────── */
export async function leaderStatus(memberId: number) {
  const plan = await loadPlan();
  const team = await one<{ n: number }>("SELECT COUNT(*) AS n FROM mlm_closure WHERE ancestor_id = ? AND depth > 0", [memberId]);
  const active = await one<{ n: number }>("SELECT COUNT(*) AS n FROM mlm_coupons WHERE issuer_member_id = ? AND issued_by = 'leader' AND is_active = 1", [memberId]);
  const teamSize = num(team?.n);
  return {
    enabled: plan.leader_coupons,
    teamSize,
    needTeam: plan.leader_min_team,
    isLeader: plan.leader_coupons && teamSize >= plan.leader_min_team,
    maxPercent: plan.leader_coupon_max_percent,
    maxActive: plan.leader_coupon_max_active,
    active: num(active?.n),
  };
}

export async function myCoupons(memberId: number): Promise<CouponRow[]> {
  return (await query<Record<string, unknown>>("SELECT * FROM mlm_coupons WHERE issuer_member_id = ? ORDER BY created_at DESC LIMIT 50", [memberId])).map(toRow);
}

export async function allCoupons(): Promise<(CouponRow & { issuer_code: string | null })[]> {
  const rows = await query<Record<string, unknown>>("SELECT c.*, m.user_id AS issuer_code FROM mlm_coupons c LEFT JOIN m_vendor_list m ON m.id = c.issuer_member_id ORDER BY c.is_active DESC, c.created_at DESC LIMIT 200");
  return rows.map((r) => ({ ...toRow(r), issuer_code: (r.issuer_code as string) ?? null }));
}

export type NewLeaderCoupon = { suffix: string; percent: number; minOrder: number; days: number; usageLimit: number; applies: Scope[] };

/** Creates a team-only percent coupon, inside the limits the admin set in mlm_plan_settings. */
export async function createLeaderCoupon(memberId: number, c: NewLeaderCoupon): Promise<{ ok: boolean; message: string }> {
  const st = await leaderStatus(memberId);
  if (!st.enabled) return { ok: false, message: "Leader coupons are switched off right now." };
  if (!st.isLeader) return { ok: false, message: `Grow your team to ${st.needTeam} people to unlock leader coupons (you have ${st.teamSize}).` };
  if (st.active >= st.maxActive) return { ok: false, message: `You can keep ${st.maxActive} coupons active at a time — switch one off first.` };
  if (c.percent <= 0 || c.percent > st.maxPercent) return { ok: false, message: `Leader coupons can give at most ${st.maxPercent}% off.` };
  if (!c.applies.length) return { ok: false, message: "Choose what the coupon works on." };
  const m = await one<{ user_id: string }>("SELECT user_id FROM m_vendor_list WHERE id = ?", [memberId]);
  if (!m) return { ok: false, message: "Member not found." };
  const code = `${m.user_id}-${c.suffix.toUpperCase()}`;
  try {
    await exec(
      `INSERT INTO mlm_coupons (code, type, value, min_order, valid_to, usage_limit, per_member_limit, applies_to, issued_by, issuer_member_id, team_only, note)
       VALUES (?, 'percent', ?, ?, CURDATE() + INTERVAL ? DAY, ?, 1, ?, 'leader', ?, 1, 'Leader coupon for their team')`,
      [code, c.percent, c.minOrder, c.days, c.usageLimit, c.applies.join(","), memberId],
    );
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return { ok: false, message: "You already have a coupon with that name." };
    throw e;
  }
  return { ok: true, message: `Coupon ${code} is live for your team.` };
}
