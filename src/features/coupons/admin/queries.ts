import "server-only";
import { one, query } from "@/lib/db";
import { csv, type CouponRow } from "../types";

export const PAGE = 20;

export type CouponListRow = CouponRow & { applied: number; given: number; net: number; claims: number };

export async function listCoupons(f: { q?: string; status?: string; scope?: string; campaign?: string; batch?: number; page: number }) {
  const where = ["c.deleted_at IS NULL"];
  const p: unknown[] = [];
  if (f.q) {
    where.push("(c.code LIKE ? OR c.title LIKE ? OR c.campaign LIKE ?)");
    p.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  if (["active", "paused", "archived"].includes(f.status ?? "")) {
    where.push("c.status = ?");
    p.push(f.status);
  }
  if (f.scope) {
    where.push("FIND_IN_SET(?, c.scopes) > 0");
    p.push(f.scope);
  }
  if (f.campaign) {
    where.push("c.campaign = ?");
    p.push(f.campaign);
  }
  if (f.batch) {
    where.push("c.batch_id = ?");
    p.push(f.batch);
  }
  const W = where.join(" AND ");
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_coupons c WHERE ${W}`, p))?.n ?? 0);
  const rows = await query<CouponListRow>(
    `SELECT c.*, COALESCE(r.applied,0) AS applied, COALESCE(r.given,0) AS given, COALESCE(r.net,0) AS net, (SELECT COUNT(*) FROM sky_coupon_claims k WHERE k.coupon_id = c.id) AS claims
     FROM sky_coupons c LEFT JOIN (SELECT coupon_id, COUNT(*) AS applied, SUM(discount) AS given, SUM(base_amount - discount) AS net FROM sky_coupon_redemptions WHERE status = 'applied' GROUP BY coupon_id) r ON r.coupon_id = c.id
     WHERE ${W} ORDER BY c.id DESC LIMIT ? OFFSET ?`,
    [...p, PAGE, (f.page - 1) * PAGE],
  );
  return { rows, total };
}

export async function exportCoupons(batch?: number) {
  return query<CouponRow & { applied: number }>(`SELECT c.*, (SELECT COUNT(*) FROM sky_coupon_redemptions r WHERE r.coupon_id = c.id AND r.status = 'applied') AS applied FROM sky_coupons c WHERE c.deleted_at IS NULL ${batch ? "AND c.batch_id = ?" : ""} ORDER BY c.id`, batch ? [batch] : []);
}

export async function exportRedemptions() {
  return query<Record<string, unknown>>(
    `SELECT r.id, c.code, c.campaign, c.variant, r.user_role, r.user_id, r.scope, r.ref, r.base_amount, r.discount, r.extra_days, r.upgrade_plan, r.payment_id, r.order_id, r.owner_role, r.owner_id, r.commission, r.applied_at
     FROM sky_coupon_redemptions r JOIN sky_coupons c ON c.id = r.coupon_id WHERE r.status = 'applied' ORDER BY r.id DESC LIMIT 20000`,
  );
}

export async function getCouponFull(id: number) {
  return one<CouponRow & { is_live: number }>("SELECT c.*, (c.expires_at IS NULL OR c.expires_at >= NOW()) AS is_live FROM sky_coupons c WHERE c.id = ? AND c.deleted_at IS NULL", [id]);
}

export async function couponRedemptions(id: number) {
  return query<{ id: number; user_role: string; user_id: number; scope: string; ref: string; status: string; discount: number; base_amount: number; applied_at: string | null; created_at: string; who: string | null }>(
    `SELECT r.id, r.user_role, r.user_id, r.scope, r.ref, r.status, r.discount, r.base_amount, r.applied_at, r.created_at,
       CASE r.user_role WHEN 'entrepreneur' THEN (SELECT name FROM eb_vendor_list WHERE id = r.user_id) WHEN 'customer' THEN (SELECT CONCAT(firstname,' ',lastname) FROM client_list WHERE id = r.user_id) ELSE NULL END AS who
     FROM sky_coupon_redemptions r WHERE r.coupon_id = ? AND r.status <> 'void' ORDER BY r.id DESC LIMIT 50`,
    [id],
  );
}

export async function couponClaims(id: number) {
  return query<{ id: number; user_role: string; user_id: number; source: string; created_at: string; who: string | null }>(
    `SELECT k.id, k.user_role, k.user_id, k.source, k.created_at,
       CASE k.user_role WHEN 'entrepreneur' THEN (SELECT name FROM eb_vendor_list WHERE id = k.user_id) WHEN 'customer' THEN (SELECT CONCAT(firstname,' ',lastname) FROM client_list WHERE id = k.user_id) ELSE NULL END AS who
     FROM sky_coupon_claims k WHERE k.coupon_id = ? ORDER BY k.id DESC LIMIT 50`,
    [id],
  );
}

/** "Who would qualify" for a coupon: counts + a small sample of names (no contact details). */
export async function qualifyPreview(c: CouponRow) {
  const scopes = csv(c.scopes);
  const types = csv(c.user_types);
  const states = csv(c.states);
  const plans = csv(c.plan_ids);
  const planScope = scopes.some((s) => s === "plan_purchase" || s === "renewal");
  const out: { role: string; label: string; count: number; sample: string[] }[] = [];

  if ((!types.length || types.includes("entrepreneur")) && (planScope || scopes.some((s) => s !== "shop_order") || !scopes.length)) {
    const w = ["e.is_active = 1"];
    const p: unknown[] = [];
    if (states.length) {
      w.push("LOWER(e.business_state) IN (?)");
      p.push(states.map((s) => s.toLowerCase()));
    }
    if (plans.length && planScope) {
      w.push("COALESCE(e.sky_plan, e.subscription_plan) IN (?)");
      p.push(plans);
    }
    if (Number(c.first_purchase_only)) w.push("NOT EXISTS (SELECT 1 FROM sky_payments x WHERE x.payer_role = 'entrepreneur' AND x.payer_id = e.id AND x.status = 'paid' AND x.purpose <> 'test_payment' AND x.total > 0)");
    if (Number(c.claim_required)) {
      w.push("EXISTS (SELECT 1 FROM sky_coupon_claims k WHERE k.coupon_id = ? AND k.user_role = 'entrepreneur' AND k.user_id = e.id)");
      p.push(c.id);
    }
    if (Number(c.per_user_limit) > 0) {
      w.push("(SELECT COUNT(*) FROM sky_coupon_redemptions r WHERE r.coupon_id = ? AND r.user_role = 'entrepreneur' AND r.user_id = e.id AND r.status = 'applied') < ?");
      p.push(c.id, Number(c.per_user_limit));
    }
    const n = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM eb_vendor_list e WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
    const s = await query<{ name: string }>(`SELECT e.name FROM eb_vendor_list e WHERE ${w.join(" AND ")} ORDER BY e.id LIMIT 6`, p);
    out.push({ role: "entrepreneur", label: "Business owners", count: n, sample: s.map((r) => r.name) });
  }
  if ((!types.length || types.includes("customer")) && scopes.some((s) => s !== "plan_purchase" && s !== "renewal")) {
    const w = ["u.status = 1", "u.delete_flag = 0"];
    const p: unknown[] = [];
    if (Number(c.first_purchase_only)) w.push("NOT EXISTS (SELECT 1 FROM order_list o WHERE o.client_id = u.id)");
    if (Number(c.claim_required)) {
      w.push("EXISTS (SELECT 1 FROM sky_coupon_claims k WHERE k.coupon_id = ? AND k.user_role = 'customer' AND k.user_id = u.id)");
      p.push(c.id);
    }
    if (Number(c.per_user_limit) > 0) {
      w.push("(SELECT COUNT(*) FROM sky_coupon_redemptions r WHERE r.coupon_id = ? AND r.user_role = 'customer' AND r.user_id = u.id AND r.status = 'applied') < ?");
      p.push(c.id, Number(c.per_user_limit));
    }
    const n = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM client_list u WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
    const s = await query<{ name: string }>(`SELECT CONCAT(u.firstname,' ',u.lastname) AS name FROM client_list u WHERE ${w.join(" AND ")} ORDER BY u.id LIMIT 6`, p);
    out.push({ role: "customer", label: "Shoppers", count: n, sample: s.map((r) => r.name) });
  }
  return out;
}

/* ── Links ─────────────────────────────────────────────────────────────────────────────── */
export type LinkListRow = { id: number; token: string; label: string; kind: string; coupon_code: string | null; grant_plan: string | null; grant_days: number | null; free_months: number | null; audience: string; target_email: string | null; target_user_id: number | null; target_mobile: string | null; uses_limit: number | null; used_count: number; expires_at: string | null; status: string; created_at: string; live: number };
export async function listLinks(f: { q?: string; status?: string; page: number }) {
  const w = ["1=1"];
  const p: unknown[] = [];
  if (f.q) {
    w.push("(l.label LIKE ? OR l.token LIKE ? OR l.target_email LIKE ?)");
    p.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  if (["active", "paused", "revoked"].includes(f.status ?? "")) {
    w.push("l.status = ?");
    p.push(f.status);
  }
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_coupon_links l WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
  const rows = await query<LinkListRow>(
    `SELECT l.id, l.token, l.label, l.kind, c.code AS coupon_code, l.grant_plan, l.grant_days, l.free_months, l.audience, l.target_email, l.target_user_id, l.target_mobile, l.uses_limit, l.used_count, l.expires_at, l.status, l.created_at,
            (l.expires_at IS NULL OR l.expires_at >= NOW()) AS live
     FROM sky_coupon_links l LEFT JOIN sky_coupons c ON c.id = l.coupon_id WHERE ${w.join(" AND ")} ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    [...p, PAGE, (f.page - 1) * PAGE],
  );
  return { rows, total };
}

export async function linkUses(linkId?: number) {
  return query<{ id: number; link_id: number; label: string; user_role: string; user_id: number; detail: string | null; created_at: string; who: string | null }>(
    `SELECT u.id, u.link_id, l.label, u.user_role, u.user_id, u.detail, u.created_at,
       CASE u.user_role WHEN 'entrepreneur' THEN (SELECT name FROM eb_vendor_list WHERE id = u.user_id) WHEN 'customer' THEN (SELECT CONCAT(firstname,' ',lastname) FROM client_list WHERE id = u.user_id) ELSE NULL END AS who
     FROM sky_coupon_link_uses u JOIN sky_coupon_links l ON l.id = u.link_id ${linkId ? "WHERE u.link_id = ?" : ""} ORDER BY u.id DESC LIMIT 40`,
    linkId ? [linkId] : [],
  );
}

/* ── Grants / trials ───────────────────────────────────────────────────────────────────── */
export type GrantListRow = { id: number; entrepreneur_id: number; who: string | null; email: string | null; plan_id: string; kind: string; source: string; starts_on: string; ends_on: string; status: string; after_action: string; extended_days: number; note: string | null; days_left: number; link_label: string | null };
export async function listGrants(f: { status?: string; page: number }) {
  const w = ["1=1"];
  const p: unknown[] = [];
  if (["active", "ended", "revoked", "converted"].includes(f.status ?? "")) {
    w.push("g.status = ?");
    p.push(f.status);
  }
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_plan_grants g WHERE ${w.join(" AND ")}`, p))?.n ?? 0);
  const rows = await query<GrantListRow>(
    `SELECT g.id, g.entrepreneur_id, e.name AS who, e.email, g.plan_id, g.kind, g.source, DATE_FORMAT(g.starts_on,'%Y-%m-%d') AS starts_on, DATE_FORMAT(g.ends_on,'%Y-%m-%d') AS ends_on, g.status, g.after_action, g.extended_days, g.note,
            DATEDIFF(g.ends_on, CURDATE()) AS days_left, l.label AS link_label
     FROM sky_plan_grants g LEFT JOIN eb_vendor_list e ON e.id = g.entrepreneur_id LEFT JOIN sky_coupon_links l ON l.id = g.link_id WHERE ${w.join(" AND ")} ORDER BY g.id DESC LIMIT ? OFFSET ?`,
    [...p, PAGE, (f.page - 1) * PAGE],
  );
  return { rows, total };
}

/** Everyone currently on a trial (sign-up trial or free months) — for the "who is on a trial / grant" view. */
export async function trialAccounts(limit = 30) {
  return query<{ id: number; name: string; email: string; plan: string; ends: string; days_left: number; kind: string }>(
    `SELECT id, name, email, COALESCE(sky_plan, subscription_plan) AS plan, DATE_FORMAT(subscription_end_date,'%Y-%m-%d') AS ends, DATEDIFF(subscription_end_date, CURDATE()) AS days_left,
       CASE WHEN subscription_id LIKE 'TRIAL%' THEN 'trial' WHEN subscription_id LIKE 'FREE-GRANT%' THEN 'free months (link)' WHEN subscription_id LIKE 'FREE-%' THEN 'free months' WHEN subscription_id LIKE 'GRANT%' THEN 'granted' ELSE 'other' END AS kind
     FROM eb_vendor_list WHERE is_active = 1 AND (subscription_id LIKE 'TRIAL%' OR subscription_id LIKE 'FREE-%' OR subscription_id LIKE 'GRANT%') ORDER BY subscription_end_date LIMIT ?`,
    [limit],
  );
}

/* ── Plan expiry watch-list ────────────────────────────────────────────────────────────── */
export type ExpiryRow = { id: number; name: string; email: string; plan: string; ends: string | null; days_left: number | null; sub: string | null; lapsed: number; prev_plan: string | null };
export async function expiryList(kind: "soon" | "grace" | "lapsed", graceDays: number, within = 14) {
  const base = `SELECT e.id, e.name, e.email, COALESCE(e.sky_plan, e.subscription_plan) AS plan, DATE_FORMAT(e.subscription_end_date,'%Y-%m-%d') AS ends, DATEDIFF(e.subscription_end_date, CURDATE()) AS days_left, e.subscription_id AS sub,
       (e.subscription_id LIKE 'LAPSED-%') AS lapsed, (SELECT plan_id FROM sky_plan_lapses l WHERE l.entrepreneur_id = e.id AND l.restored_at IS NULL ORDER BY l.id DESC LIMIT 1) AS prev_plan FROM eb_vendor_list e WHERE e.is_active = 1`;
  if (kind === "soon") return query<ExpiryRow>(`${base} AND e.subscription_end_date IS NOT NULL AND e.subscription_id NOT LIKE 'LAPSED-%' AND DATEDIFF(e.subscription_end_date, CURDATE()) BETWEEN 0 AND ? ORDER BY e.subscription_end_date LIMIT 100`, [within]);
  if (kind === "grace") return query<ExpiryRow>(`${base} AND e.subscription_end_date IS NOT NULL AND e.subscription_id NOT LIKE 'LAPSED-%' AND DATEDIFF(e.subscription_end_date, CURDATE()) < 0 AND DATEDIFF(e.subscription_end_date, CURDATE()) >= ? ORDER BY e.subscription_end_date LIMIT 100`, [-graceDays]);
  return query<ExpiryRow>(`${base} AND e.subscription_id LIKE 'LAPSED-%' ORDER BY e.subscription_end_date DESC LIMIT 100`);
}

/** Entrepreneurs past the grace period that the next job run would downgrade (unless already lapsed / on the downgrade plan / negotiated). */
export async function pendingDowngrades(graceDays: number, downgradeTo: string) {
  return Number((await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM eb_vendor_list e LEFT JOIN sky_plan_details d ON d.plan_id = COALESCE(e.sky_plan, e.subscription_plan)
     WHERE e.is_active = 1 AND e.subscription_end_date IS NOT NULL AND DATEDIFF(e.subscription_end_date, CURDATE()) < ? AND COALESCE(e.subscription_id,'') NOT LIKE 'LAPSED-%' AND COALESCE(e.sky_plan, e.subscription_plan) <> ? AND COALESCE(d.contact_only,0) = 0`,
    [-graceDays, downgradeTo],
  ))?.n ?? 0);
}

/* ── Reports ───────────────────────────────────────────────────────────────────────────── */
export async function reportData(days: number) {
  const since = `NOW() - INTERVAL ${Math.max(1, Math.min(365, days))} DAY`;
  const totals = await one<{ n: number; discount: number; net: number; base: number }>(`SELECT COUNT(*) AS n, COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(base_amount - discount),0) AS net, COALESCE(SUM(base_amount),0) AS base FROM sky_coupon_redemptions WHERE status = 'applied' AND applied_at >= ${since}`);
  const attempts = await one<{ n: number; ok: number }>(`SELECT COUNT(*) AS n, COALESCE(SUM(ok),0) AS ok FROM sky_coupon_attempts WHERE created_at >= ${since}`);
  const daily = await query<{ d: string; n: number; discount: number }>(`SELECT DATE_FORMAT(applied_at,'%Y-%m-%d') AS d, COUNT(*) AS n, SUM(discount) AS discount FROM sky_coupon_redemptions WHERE status = 'applied' AND applied_at >= ${since} GROUP BY d ORDER BY d`);
  const byCoupon = await query<{ code: string; title: string; n: number; discount: number; net: number }>(`SELECT c.code, c.title, COUNT(*) AS n, SUM(r.discount) AS discount, SUM(r.base_amount - r.discount) AS net FROM sky_coupon_redemptions r JOIN sky_coupons c ON c.id = r.coupon_id WHERE r.status = 'applied' AND r.applied_at >= ${since} GROUP BY c.id ORDER BY n DESC, discount DESC LIMIT 10`);
  const byScope = await query<{ scope: string; n: number; discount: number }>(`SELECT scope, COUNT(*) AS n, SUM(discount) AS discount FROM sky_coupon_redemptions WHERE status = 'applied' AND applied_at >= ${since} GROUP BY scope ORDER BY n DESC`);
  // A/B: coupons grouped by campaign + variant
  const ab = await query<{ campaign: string; variant: string | null; coupons: number; tried: number; redeemed: number; discount: number; net: number }>(
    `SELECT COALESCE(c.campaign,'(no campaign)') AS campaign, c.variant, COUNT(DISTINCT c.id) AS coupons,
       COALESCE((SELECT COUNT(*) FROM sky_coupon_attempts a JOIN sky_coupons c2 ON c2.id = a.coupon_id WHERE a.ok = 1 AND c2.campaign <=> c.campaign AND c2.variant <=> c.variant AND a.created_at >= ${since}),0) AS tried,
       COALESCE(SUM(r.n),0) AS redeemed, COALESCE(SUM(r.discount),0) AS discount, COALESCE(SUM(r.net),0) AS net
     FROM sky_coupons c LEFT JOIN (SELECT coupon_id, COUNT(*) AS n, SUM(discount) AS discount, SUM(base_amount - discount) AS net FROM sky_coupon_redemptions WHERE status = 'applied' AND applied_at >= ${since} GROUP BY coupon_id) r ON r.coupon_id = c.id
     WHERE c.deleted_at IS NULL AND (c.campaign IS NOT NULL OR r.n IS NOT NULL) GROUP BY c.campaign, c.variant ORDER BY redeemed DESC LIMIT 30`,
  );
  const fraud = await query<{ who: string; n: number; failed: number }>(`SELECT COALESCE(CONCAT(user_role,' #',user_id), CONCAT('ip ', ip)) AS who, COUNT(*) AS n, SUM(1 - ok) AS failed FROM sky_coupon_attempts WHERE created_at >= ${since} GROUP BY who HAVING failed >= 3 ORDER BY failed DESC LIMIT 10`);
  const owners = await query<{ owner_role: string; owner_id: number; n: number; commission: number; code: string }>(`SELECT r.owner_role, r.owner_id, COUNT(*) AS n, SUM(r.commission) AS commission, MIN(c.code) AS code FROM sky_coupon_redemptions r JOIN sky_coupons c ON c.id = r.coupon_id WHERE r.status = 'applied' AND r.owner_id IS NOT NULL AND r.applied_at >= ${since} GROUP BY r.owner_role, r.owner_id ORDER BY commission DESC LIMIT 10`);
  const active = Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_coupons WHERE deleted_at IS NULL AND status = 'active'"))?.n ?? 0);
  return { totals, attempts, daily, byCoupon, byScope, ab, fraud, owners, active };
}

export async function salePlans() {
  return query<{ plan_id: string; plan_name: string }>("SELECT s.plan_id, s.plan_name FROM subscription_plans s JOIN sky_plan_details d ON d.plan_id = s.plan_id WHERE s.plan_type = 'eb_vendor' AND s.is_active = 1 ORDER BY d.sort_order");
}
