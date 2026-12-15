import "server-only";
import { randomBytes } from "node:crypto";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { csv, normCode } from "./types";
import { grantPlan } from "./grants";

// Custom links: /c/<token>. One link = one offer (a coupon to claim, a plan for N days, or "first N months free"),
// open to anyone, to one specific person (id / e-mail / mobile) or to a segment (plans / states / new members).
export type LinkRow = {
  id: number; token: string; label: string; kind: "coupon" | "grant" | "free_months"; coupon_id: number | null; grant_plan: string | null; grant_days: number | null; free_months: number | null;
  after_action: "revert" | "ask_pay"; target_role: string; audience: "anyone" | "user" | "segment"; target_user_id: number | null; target_email: string | null; target_mobile: string | null;
  seg_plans: string | null; seg_states: string | null; seg_joined_days: number | null; uses_limit: number | null; used_count: number; starts_at: string | null; expires_at: string | null;
  status: "active" | "paused" | "revoked"; note: string | null; created_by: number | null; created_at: string; updated_at: string;
  is_started: number; is_live: number;
};

export const linkUrl = (token: string) => `${env.appUrl}/c/${token}`;
export const newToken = () => randomBytes(9).toString("base64url").replace(/[-_]/g, "x").toLowerCase();
export const cleanToken = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);

const SELECT = `SELECT l.*, (l.starts_at IS NULL OR l.starts_at <= NOW()) AS is_started, (l.expires_at IS NULL OR l.expires_at >= NOW()) AS is_live FROM sky_coupon_links l`;
export async function getLinkByToken(token: string): Promise<LinkRow | null> {
  const t = cleanToken(token);
  return t ? one<LinkRow>(`${SELECT} WHERE l.token = ?`, [t]) : null;
}
export async function getLink(id: number): Promise<LinkRow | null> {
  return one<LinkRow>(`${SELECT} WHERE l.id = ?`, [id]);
}

export type Visitor = { role: string; id: number; email: string; name?: string };

/** Mobile / state / join date of the signed-in person (entrepreneurs and customers), for targeting by mobile or segment. */
async function profileOf(v: Visitor): Promise<{ mobile: string; state: string; plan: string; joinedDays: number | null }> {
  if (v.role === "entrepreneur") {
    const r = await one<{ mobile: string; business_state: string | null; plan: string | null; days: number | null }>("SELECT mobile, business_state, COALESCE(sky_plan, subscription_plan) AS plan, DATEDIFF(CURDATE(), DATE(registration_date)) AS days FROM eb_vendor_list WHERE id = ?", [v.id]);
    return { mobile: r?.mobile ?? "", state: r?.business_state ?? "", plan: r?.plan ?? "", joinedDays: r?.days == null ? null : Number(r.days) };
  }
  if (v.role === "customer") {
    const r = await one<{ mobile: string | null; contact: string | null; days: number | null }>("SELECT mobile, contact, DATEDIFF(CURDATE(), DATE(registration_date)) AS days FROM client_list WHERE id = ?", [v.id]);
    return { mobile: r?.mobile || r?.contact || "", state: "", plan: "", joinedDays: r?.days == null ? null : Number(r.days) };
  }
  return { mobile: "", state: "", plan: "", joinedDays: null };
}
const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

export type Eligibility = { ok: true } | { ok: false; error: string; reason: "closed" | "signin" | "wrong_role" | "not_you" | "used" | "limit" };

export async function linkEligibility(l: LinkRow, v: Visitor | null): Promise<Eligibility> {
  if (l.status !== "active") return { ok: false, error: "This link isn't active any more.", reason: "closed" };
  if (!Number(l.is_started)) return { ok: false, error: "This offer hasn't started yet.", reason: "closed" };
  if (!Number(l.is_live)) return { ok: false, error: "This offer has expired.", reason: "closed" };
  if (l.uses_limit != null && Number(l.used_count) >= Number(l.uses_limit)) return { ok: false, error: "This offer has been fully claimed.", reason: "limit" };
  if (!v) return { ok: false, error: "Sign in or create your account to claim this.", reason: "signin" };
  if (v.role !== l.target_role) return { ok: false, error: l.target_role === "entrepreneur" ? "This offer is for Business Engine accounts. Sign in as a business to claim it." : `This offer is for ${l.target_role} accounts.`, reason: "wrong_role" };
  const used = await one("SELECT id FROM sky_coupon_link_uses WHERE link_id = ? AND user_role = ? AND user_id = ?", [l.id, v.role, v.id]);
  if (used) return { ok: false, error: "You've already claimed this offer.", reason: "used" };
  if (l.audience === "user") {
    const p = await profileOf(v);
    const mine =
      (l.target_user_id != null && Number(l.target_user_id) === v.id) ||
      (l.target_email && l.target_email.trim().toLowerCase() === v.email.trim().toLowerCase()) ||
      (l.target_mobile && digits(l.target_mobile).length >= 6 && digits(l.target_mobile) === digits(p.mobile));
    if (!mine) return { ok: false, error: "This offer was made for someone else.", reason: "not_you" };
  } else if (l.audience === "segment") {
    const p = await profileOf(v);
    const plans = csv(l.seg_plans);
    const states = csv(l.seg_states).map((s) => s.toLowerCase());
    if (plans.length && !plans.includes(p.plan)) return { ok: false, error: "This offer isn't for your current plan.", reason: "not_you" };
    if (states.length && !states.includes(p.state.trim().toLowerCase())) return { ok: false, error: "This offer isn't available in your state.", reason: "not_you" };
    if (l.seg_joined_days != null && (p.joinedDays == null || p.joinedDays > Number(l.seg_joined_days))) return { ok: false, error: "This offer is for new members.", reason: "not_you" };
  }
  return { ok: true };
}

export type RedeemResult = { ok: true; message: string; redirect: string; grantId?: number } | { ok: false; error: string };

export async function redeemLink(token: string, v: Visitor, planId?: string): Promise<RedeemResult> {
  const l = await getLinkByToken(token);
  if (!l) return { ok: false, error: "We couldn't find that link." };
  const el = await linkEligibility(l, v);
  if (!el.ok) return { ok: false, error: el.error };

  // Claim the slot first (the unique key + guarded counter make a double click or two devices harmless).
  const use = await exec("INSERT IGNORE INTO sky_coupon_link_uses (link_id, user_role, user_id) VALUES (?,?,?)", [l.id, v.role, v.id]);
  if (!use.affectedRows) return { ok: false, error: "You've already claimed this offer." };
  const bumped = await exec("UPDATE sky_coupon_links SET used_count = used_count + 1 WHERE id = ? AND (uses_limit IS NULL OR used_count < uses_limit)", [l.id]);
  const undo = async () => {
    await exec("DELETE FROM sky_coupon_link_uses WHERE id = ?", [use.insertId]);
    if (bumped.affectedRows) await exec("UPDATE sky_coupon_links SET used_count = GREATEST(used_count - 1, 0) WHERE id = ?", [l.id]);
  };
  if (!bumped.affectedRows) {
    await undo();
    return { ok: false, error: "This offer has been fully claimed." };
  }

  if (l.kind === "coupon") {
    const c = l.coupon_id ? await one<{ id: number; code: string; status: string }>("SELECT id, code, status FROM sky_coupons WHERE id = ? AND deleted_at IS NULL", [l.coupon_id]) : null;
    if (!c || c.status !== "active") {
      await undo();
      return { ok: false, error: "That coupon isn't available any more." };
    }
    await exec("INSERT IGNORE INTO sky_coupon_claims (coupon_id, user_role, user_id, source, link_id) VALUES (?,?,?, 'link', ?)", [c.id, v.role, v.id, l.id]);
    await exec("UPDATE sky_coupon_link_uses SET detail = ? WHERE id = ?", [`Claimed coupon ${c.code}`, use.insertId]);
    const dest = v.role === "entrepreneur" ? `/engine/billing?coupon=${encodeURIComponent(c.code)}` : v.role === "customer" ? `/cart?coupon=${encodeURIComponent(c.code)}` : "/";
    return { ok: true, message: `Coupon ${c.code} is yours — it will be applied at checkout.`, redirect: dest };
  }

  const plan = l.kind === "grant" ? l.grant_plan : l.grant_plan || planId;
  if (!plan) {
    await undo();
    return { ok: false, error: "Choose the plan you want first." };
  }
  const r = await grantPlan({
    entrepreneurId: v.id,
    planId: plan,
    days: l.kind === "grant" ? Number(l.grant_days) : undefined,
    months: l.kind === "free_months" ? Number(l.free_months) : undefined,
    kind: l.kind === "grant" ? "grant" : "free_months",
    source: "link",
    linkId: l.id,
    afterAction: l.kind === "grant" ? l.after_action : "ask_pay",
    note: `Link: ${l.label}`,
  });
  if (!r.ok) {
    await undo();
    return { ok: false, error: r.error };
  }
  await exec("UPDATE sky_coupon_link_uses SET grant_id = ?, detail = ? WHERE id = ?", [r.grantId, `${r.planName} until ${r.until}`, use.insertId]);
  return { ok: true, grantId: r.grantId, message: l.kind === "grant" ? `${r.planName} is on until ${r.until}.` : `${r.planName} is on and free until ${r.until}. We'll remind you before the first payment.`, redirect: "/engine/billing" };
}

export { normCode };
