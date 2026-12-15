import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { getSetting } from "@/lib/settings";
import { PLAN_SCOPES, csv, normCode, type CouponRow, type CouponScope, type PricedBasket, type PriceLine, describeCoupon } from "./types";

// Coupon engine: validation, stacking, price maths, reservations. Docs: docs/modules/coupons.md
// Everything here runs on the server; the browser only ever sends a code and a scope+ref, never an amount.

export type Who = { role: string; id: number } | null;
export const round2 = (n: number) => Math.round(n * 100) / 100;
const RANK: Record<string, number> = { starter: 1, spark: 1, growth: 2, ignite: 2, accelerator: 3, ascend: 3, summit: 4, enterprise: 5, titan: 5, empire: 6 };

const SELECT = `SELECT c.*, (c.starts_at IS NULL OR c.starts_at <= NOW()) AS is_started, (c.expires_at IS NULL OR c.expires_at >= NOW()) AS is_live FROM sky_coupons c`;
type Loaded = CouponRow & { is_started: number; is_live: number };

export async function couponsOn(): Promise<boolean> {
  return flag("coupons", true);
}

export async function getCouponByCode(code: string, conn?: PoolConnection, lock = false): Promise<Loaded | null> {
  const c = normCode(code);
  if (!c) return null;
  return one<Loaded>(`${SELECT} WHERE c.code = ? AND c.deleted_at IS NULL ${lock ? "FOR UPDATE" : ""}`, [c], conn);
}

export async function getCoupon(id: number): Promise<Loaded | null> {
  return one<Loaded>(`${SELECT} WHERE c.id = ?`, [id]);
}

export type Ctx = {
  user: Who;
  scope: CouponScope;
  /** Amount the discount is worked out on (before GST). */
  base: number;
  /** Amount used for the "minimum amount" rule (defaults to base). */
  minBase?: number;
  planId?: string | null;
  state?: string | null;
  /** Shop: the cart lines, so category / product targeting can be checked and the eligible part priced. */
  lines?: { productId: number; categoryId: number | null; amount: number }[];
  conn?: PoolConnection;
};
export type Evaluated = { ok: true; discount: number; extraDays: number; upgradePlan: string | null; eligibleBase: number } | { ok: false; error: string };

const fail = (error: string): Evaluated => ({ ok: false, error });

/** Does `user` already have a purchase? (first-purchase-only rule). */
async function hasPurchased(user: NonNullable<Who>, scope: CouponScope, conn?: PoolConnection): Promise<boolean> {
  if (scope === "shop_order") {
    const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM order_list WHERE client_id = ? AND user_type = 'customer'", [user.id], conn).catch(() => null);
    return Number(r?.n) > 0;
  }
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_payments WHERE payer_role = ? AND payer_id = ? AND status = 'paid' AND purpose <> 'test_payment' AND total > 0", [user.role, user.id], conn);
  return Number(r?.n) > 0;
}

/** Pure rule check for one coupon. Never trusts the browser; used by the plan, renewal, payment and shop paths. */
export async function evaluate(c: Loaded, ctx: Ctx): Promise<Evaluated> {
  if (c.deleted_at || c.status !== "active") return fail("That code isn't active right now.");
  if (!Number(c.is_started)) return fail("That code hasn't started yet.");
  if (!Number(c.is_live)) return fail("That code has expired.");
  if (!csv(c.scopes).includes(ctx.scope)) return fail(`That code isn't valid for ${scopeWords(ctx.scope)}.`);
  if (c.usage_limit != null && Number(c.used_count) >= Number(c.usage_limit)) return fail("That code has been fully used.");

  const needsUser = Number(c.per_user_limit) > 0 || Number(c.first_purchase_only) === 1 || Number(c.claim_required) === 1 || csv(c.user_types).length > 0;
  if (needsUser && !ctx.user) return fail("Please sign in to use this code.");
  if (ctx.user) {
    const types = csv(c.user_types);
    if (types.length && !types.includes(ctx.user.role)) return fail("That code isn't for your kind of account.");
    if (Number(c.claim_required) === 1) {
      const claim = await one("SELECT id FROM sky_coupon_claims WHERE coupon_id = ? AND user_role = ? AND user_id = ?", [c.id, ctx.user.role, ctx.user.id], ctx.conn);
      if (!claim) return fail("That code was made for someone else.");
    }
    if (Number(c.per_user_limit) > 0) {
      const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_coupon_redemptions WHERE coupon_id = ? AND user_role = ? AND user_id = ? AND status = 'applied'", [c.id, ctx.user.role, ctx.user.id], ctx.conn);
      if (Number(used?.n) >= Number(c.per_user_limit)) return fail("You've already used this code.");
    }
    if (Number(c.first_purchase_only) === 1 && (await hasPurchased(ctx.user, ctx.scope, ctx.conn))) return fail("That code is for first purchases only.");
  }
  const states = csv(c.states).map((s) => s.toLowerCase());
  if (states.length && !(ctx.state && states.includes(ctx.state.trim().toLowerCase()))) return fail("That code isn't available in your state.");

  // Plan targeting (only when we know which plan is being bought; a "*" reservation is re-checked at payment time).
  const isPlan = PLAN_SCOPES.includes(ctx.scope);
  const plans = csv(c.plan_ids);
  if (isPlan && plans.length && ctx.planId && !plans.includes(ctx.planId)) return fail(`That code is only for the ${plans.map(cap).join(" / ")} plan${plans.length > 1 ? "s" : ""}.`);

  // Shop targeting: category / product
  let eligible = ctx.base;
  const cats = csv(c.category_ids).map(Number);
  const prods = csv(c.product_ids).map(Number);
  if (ctx.scope === "shop_order" && ctx.lines && (cats.length || prods.length)) {
    const hit = ctx.lines.filter((l) => prods.includes(l.productId) || (l.categoryId != null && cats.includes(l.categoryId)));
    if (!hit.length) return fail("That code is for specific products that aren't in your cart.");
    eligible = hit.reduce((n, l) => n + l.amount, 0);
  }
  if (Number(c.min_amount) > 0 && (ctx.minBase ?? ctx.base) < Number(c.min_amount)) return fail(`Spend at least ₹${Number(c.min_amount).toLocaleString("en-IN")} to use this code.`);

  const value = Number(c.value);
  if (c.kind === "percent" || c.kind === "flat") {
    let d = c.kind === "percent" ? (eligible * value) / 100 : value;
    if (c.max_discount != null) d = Math.min(d, Number(c.max_discount));
    d = round2(Math.min(d, eligible));
    return d > 0 ? { ok: true, discount: d, extraDays: 0, upgradePlan: null, eligibleBase: eligible } : fail("That code gives no discount on this purchase.");
  }
  if (!isPlan) return fail("That code only works on plan purchases and renewals.");
  if (c.kind === "free_days") return value >= 1 ? { ok: true, discount: 0, extraDays: Math.floor(value), upgradePlan: null, eligibleBase: eligible } : fail("That code gives no free days.");
  // upgrade: pay for the plan chosen, get a higher one
  const up = c.upgrade_plan ?? "";
  if (!up) return fail("That upgrade isn't set up properly.");
  if (ctx.planId && (RANK[up] ?? 0) <= (RANK[ctx.planId] ?? 0)) return fail("That upgrade isn't higher than the plan you chose.");
  return { ok: true, discount: 0, extraDays: 0, upgradePlan: up, eligibleBase: eligible };
}

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const scopeWords = (s: CouponScope) => ({ plan_purchase: "plan purchases", renewal: "renewals", shop_order: "shop orders", course: "courses", webinar: "webinars", ads_credit: "ad credit" })[s];

/** Two coupons may be used together only when both are stackable and not in the same stack group. */
export function canStack(a: Pick<CouponRow, "stackable" | "stack_group">, b: Pick<CouponRow, "stackable" | "stack_group">): boolean {
  if (!Number(a.stackable) || !Number(b.stackable)) return false;
  return !(a.stack_group && b.stack_group && a.stack_group === b.stack_group);
}

/** Apply a list of candidates in priority order: skips whatever fails or can't be stacked; percent coupons work on what is left. */
export async function combine(candidates: { c: Loaded; source: string; redemptionId: number | null }[], ctx: Ctx, gstPercent = 0): Promise<PricedBasket & { skipped: { code: string; error: string }[] }> {
  const sorted = [...candidates].sort((a, b) => Number(a.c.priority) - Number(b.c.priority) || a.c.id - b.c.id);
  let running = ctx.base;
  const lines: PriceLine[] = [];
  const skipped: { code: string; error: string }[] = [];
  const taken: Loaded[] = [];
  let extraDays = 0;
  let upgradePlan: string | null = null;
  for (const cand of sorted) {
    if (taken.some((t) => t.id === cand.c.id)) continue;
    if (taken.length && !taken.every((t) => canStack(t, cand.c))) {
      skipped.push({ code: cand.c.code, error: `${cand.c.code} can't be combined with ${taken.map((t) => t.code).join(" + ")}.` });
      continue;
    }
    const r = await evaluate(cand.c, { ...ctx, base: running, minBase: ctx.minBase ?? ctx.base });
    if (!r.ok) {
      skipped.push({ code: cand.c.code, error: r.error });
      continue;
    }
    if (r.upgradePlan && upgradePlan) {
      skipped.push({ code: cand.c.code, error: "Only one plan upgrade can be used at a time." });
      continue;
    }
    taken.push(cand.c);
    running = round2(Math.max(0, running - r.discount));
    extraDays += r.extraDays;
    upgradePlan = r.upgradePlan ?? upgradePlan;
    lines.push({ couponId: cand.c.id, redemptionId: cand.redemptionId, code: cand.c.code, title: cand.c.title, text: describeCoupon(cand.c), discount: r.discount, extraDays: r.extraDays, upgradePlan: r.upgradePlan, source: cand.source });
  }
  const discount = round2(ctx.base - running);
  const gst = round2((running * gstPercent) / 100);
  return { base: ctx.base, discount, amount: running, gst, total: round2(running + gst), extraDays, upgradePlan, lines, skipped };
}

/** Reserved coupons for this buyer + thing ("*" holds apply to any plan) and the auto-apply campaigns they qualify for. */
async function candidatesFor(user: NonNullable<Who>, scope: CouponScope, ref: string) {
  const reserved = await query<Loaded & { rid: number; rsource: string }>(
    `SELECT c.*, (c.starts_at IS NULL OR c.starts_at <= NOW()) AS is_started, (c.expires_at IS NULL OR c.expires_at >= NOW()) AS is_live, r.id AS rid, r.source AS rsource
     FROM sky_coupon_redemptions r JOIN sky_coupons c ON c.id = r.coupon_id
     WHERE r.user_role = ? AND r.user_id = ? AND r.scope = ? AND r.status = 'reserved' AND r.ref IN (?, '*') AND c.deleted_at IS NULL`,
    [user.role, user.id, scope, ref],
  );
  const have = new Set(reserved.map((r) => r.id));
  const autos = await query<Loaded>(
    `${SELECT} WHERE c.auto_apply = 1 AND c.status = 'active' AND c.deleted_at IS NULL AND FIND_IN_SET(?, c.scopes) > 0 ORDER BY c.priority, c.id LIMIT 20`,
    [scope],
  );
  return [
    ...reserved.map((r) => ({ c: r as Loaded, source: r.rsource || "code", redemptionId: r.rid })),
    ...autos.filter((a) => !have.has(a.id)).map((c) => ({ c, source: "auto", redemptionId: null as number | null })),
  ];
}

export type BasketInput = { user: Who; scope: CouponScope; ref: string; base: number; planId?: string | null; state?: string | null; gstPercent?: number; conn?: PoolConnection };

/** Price a plan / course / webinar / ad top-up with whatever coupons the buyer has applied. `base` and the result are before GST. */
export async function priceBasket(i: BasketInput): Promise<PricedBasket & { skipped: { code: string; error: string }[] }> {
  const plain = { base: i.base, discount: 0, amount: i.base, gst: round2((i.base * (i.gstPercent ?? 0)) / 100), total: round2(i.base + (i.base * (i.gstPercent ?? 0)) / 100), extraDays: 0, upgradePlan: null, lines: [], skipped: [] };
  if (!i.user || !(await couponsOn())) return plain;
  try {
    const cands = await candidatesFor(i.user, i.scope, i.ref);
    if (!cands.length) return plain;
    return await combine(cands, { user: i.user, scope: i.scope, base: i.base, planId: i.planId, state: i.state, conn: i.conn }, i.gstPercent ?? 0);
  } catch (e) {
    console.error("[coupons] priceBasket", e);
    return plain;
  }
}

/* ── Fraud guard + attempt log ─────────────────────────────────────────────────────────── */
export async function logAttempt(a: { couponId?: number | null; code: string; user: Who; scope?: string; ok: boolean; reason?: string; ip?: string | null }) {
  await exec("INSERT INTO sky_coupon_attempts (coupon_id, code, user_role, user_id, scope, ok, reason, ip) VALUES (?,?,?,?,?,?,?,?)", [a.couponId ?? null, a.code.slice(0, 40), a.user?.role ?? null, a.user?.id ?? null, a.scope ?? null, a.ok ? 1 : 0, (a.reason ?? "").slice(0, 160) || null, a.ip ?? null]).catch(() => undefined);
}

/** Too many tries (right or wrong) in 10 minutes from one person or address → slow down. Persisted so a restart does not reset it. */
export async function tooManyAttempts(user: Who, ip: string | null): Promise<boolean> {
  const max = Math.max(3, Number(await getSetting("coupon_rate_limit", "12")) || 12);
  const r = await one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sky_coupon_attempts WHERE created_at > NOW() - INTERVAL 10 MINUTE AND ((user_role = ? AND user_id = ?) OR (? IS NOT NULL AND ip = ?))",
    [user?.role ?? "", user?.id ?? 0, ip, ip],
  );
  return Number(r?.n) >= max;
}

/* ── Reservations ──────────────────────────────────────────────────────────────────────── */
export async function mySavedCoupons(user: NonNullable<Who>, scope: CouponScope, ref: string) {
  return query<{ id: number; code: string; title: string; kind: string; value: number; max_discount: number | null; upgrade_plan: string | null; rid: number }>(
    `SELECT c.id, c.code, c.title, c.kind, c.value, c.max_discount, c.upgrade_plan, r.id AS rid
     FROM sky_coupon_redemptions r JOIN sky_coupons c ON c.id = r.coupon_id
     WHERE r.user_role = ? AND r.user_id = ? AND r.scope = ? AND r.status = 'reserved' AND r.ref IN (?, '*') ORDER BY r.id`,
    [user.role, user.id, scope, ref],
  );
}

/** Coupons this person was given (claims) and can still use for a scope — shown as one-tap chips next to the code box. */
export async function claimedFor(user: NonNullable<Who>, scope: CouponScope) {
  return query<{ id: number; code: string; title: string; kind: string; value: number; max_discount: number | null; upgrade_plan: string | null }>(
    `SELECT c.id, c.code, c.title, c.kind, c.value, c.max_discount, c.upgrade_plan FROM sky_coupon_claims k JOIN sky_coupons c ON c.id = k.coupon_id
     WHERE k.user_role = ? AND k.user_id = ? AND c.status = 'active' AND c.deleted_at IS NULL AND (c.expires_at IS NULL OR c.expires_at >= NOW()) AND FIND_IN_SET(?, c.scopes) > 0
       AND (c.usage_limit IS NULL OR c.used_count < c.usage_limit)
       AND (c.per_user_limit = 0 OR (SELECT COUNT(*) FROM sky_coupon_redemptions x WHERE x.coupon_id = c.id AND x.user_role = k.user_role AND x.user_id = k.user_id AND x.status = 'applied') < c.per_user_limit)
     ORDER BY k.id DESC LIMIT 6`,
    [user.role, user.id, scope],
  );
}

export async function reserve(user: NonNullable<Who>, scope: CouponScope, ref: string, couponId: number, source = "code", linkId: number | null = null) {
  await exec(
    `INSERT INTO sky_coupon_redemptions (coupon_id, user_role, user_id, scope, ref, status, source, link_id)
     VALUES (?,?,?,?,?, 'reserved', ?, ?)
     ON DUPLICATE KEY UPDATE status = IF(status = 'applied', status, 'reserved'), source = VALUES(source)`,
    [couponId, user.role, user.id, scope, ref, source, linkId],
  );
}

export async function release(user: NonNullable<Who>, redemptionId: number) {
  await exec("UPDATE sky_coupon_redemptions SET status = 'void' WHERE id = ? AND user_role = ? AND user_id = ? AND status = 'reserved'", [redemptionId, user.role, user.id]);
}

/** Reserved holds nobody paid for within 3 days are voided (job). */
export async function expireStaleReservations(): Promise<number> {
  const r = await exec("UPDATE sky_coupon_redemptions SET status = 'void' WHERE status = 'reserved' AND created_at < NOW() - INTERVAL 3 DAY");
  return r.affectedRows;
}

/* ── Payments: bind to a payment row, finalise when paid ───────────────────────────────── */
export type PaymentCouponMeta = { coupons: { redemptionId: number; couponId: number; code: string; discount: number; extraDays: number; upgradePlan: string | null }[]; base: number; discount: number; extraDays: number; upgradePlan: string | null };

/** Called when a payment row is created: makes sure each applied coupon has a redemption row (auto campaigns get one now) and returns the meta to store. */
export async function bindToPayment(b: PricedBasket, user: NonNullable<Who>, scope: CouponScope, ref: string): Promise<PaymentCouponMeta | null> {
  if (!b.lines.length) return null;
  const out: PaymentCouponMeta["coupons"] = [];
  for (const l of b.lines) {
    let rid = l.redemptionId;
    if (!rid) {
      await reserve(user, scope, ref, l.couponId, l.source);
      rid = (await one<{ id: number }>("SELECT id FROM sky_coupon_redemptions WHERE coupon_id = ? AND user_role = ? AND user_id = ? AND scope = ? AND ref = ?", [l.couponId, user.role, user.id, scope, ref]))?.id ?? null;
    }
    if (rid) out.push({ redemptionId: rid, couponId: l.couponId, code: l.code, discount: l.discount, extraDays: l.extraDays, upgradePlan: l.upgradePlan });
  }
  return { coupons: out, base: b.base, discount: b.discount, extraDays: b.extraDays, upgradePlan: b.upgradePlan };
}

export function readMeta(meta: string | null | undefined): PaymentCouponMeta | null {
  if (!meta) return null;
  try {
    const m = JSON.parse(meta) as { coupons?: PaymentCouponMeta };
    return m.coupons ?? null;
  } catch {
    return null;
  }
}

/** The effects (free days, upgrade) of the coupons a payment was priced with — handlers read this when fulfilling. */
export async function effectsOfPayment(paymentId: number): Promise<{ extraDays: number; upgradePlan: string | null; discount: number }> {
  const p = await one<{ meta: string | null }>("SELECT meta FROM sky_payments WHERE id = ?", [paymentId]);
  const m = readMeta(p?.meta);
  return { extraDays: m?.extraDays ?? 0, upgradePlan: m?.upgradePlan ?? null, discount: m?.discount ?? 0 };
}

/** After a payment is fulfilled: mark its redemptions applied, bump usage counters, record referral attribution. Safe to call twice. */
export async function finalisePayment(paymentId: number): Promise<void> {
  const p = await one<{ meta: string | null; payer_role: string; payer_id: number }>("SELECT meta, payer_role, payer_id FROM sky_payments WHERE id = ?", [paymentId]);
  const m = readMeta(p?.meta);
  if (!p || !m?.coupons.length) return;
  for (const l of m.coupons) {
    const claimed = await exec("UPDATE sky_coupon_redemptions SET status = 'applied', applied_at = NOW(), payment_id = ?, base_amount = ?, discount = ?, extra_days = ?, upgrade_plan = ? WHERE id = ? AND status <> 'applied'", [paymentId, m.base, l.discount, l.extraDays, l.upgradePlan, l.redemptionId]);
    if (!claimed.affectedRows) continue;
    await exec("UPDATE sky_coupons SET used_count = used_count + 1 WHERE id = ?", [l.couponId]);
    await attributeOwner(l.redemptionId, l.couponId, Math.max(0, m.base - m.discount));
    // other holds of the same buyer on the same thing are done
    await exec("UPDATE sky_coupon_redemptions SET status = 'void' WHERE user_role = ? AND user_id = ? AND status = 'reserved' AND id <> ? AND coupon_id = ?", [p.payer_role, p.payer_id, l.redemptionId, l.couponId]);
  }
}

/** Referral / affiliate coupon: remember who earned what (commission = owner_percent of the net amount). Payout itself is the owner programme's job. */
async function attributeOwner(redemptionId: number, couponId: number, net: number) {
  const c = await one<{ owner_role: string | null; owner_id: number | null; owner_percent: number | null }>("SELECT owner_role, owner_id, owner_percent FROM sky_coupons WHERE id = ?", [couponId]);
  if (!c?.owner_role || !c.owner_id) return;
  const commission = round2((net * Number(c.owner_percent ?? 0)) / 100);
  await exec("UPDATE sky_coupon_redemptions SET owner_role = ?, owner_id = ?, commission = ? WHERE id = ?", [c.owner_role, c.owner_id, commission, redemptionId]);
}

/* ── Shop ──────────────────────────────────────────────────────────────────────────────── */
export type ShopCouponResult = { ok: true; codes: string[]; couponIds: number[]; discount: number; label: string } | { ok: false; error: string } | null;

/**
 * Shop cart: typed code (+ auto campaigns). Returns null when coupons are off or nothing applies and nothing was typed.
 * With a transaction connection and `lock` the coupon rows are locked so limits can't be beaten by two quick orders.
 */
export async function shopCoupons(code: string, args: { user: Who; subtotal: number; lines: NonNullable<Ctx["lines"]>; state?: string | null; conn?: PoolConnection; lock?: boolean }): Promise<ShopCouponResult> {
  if (!(await couponsOn())) return code ? { ok: false, error: "That code isn't valid." } : null;
  const cands: { c: Loaded; source: string; redemptionId: number | null }[] = [];
  const typed = code ? await getCouponByCode(code, args.conn, args.lock) : null;
  if (code && !typed) return { ok: false, error: "That code isn't valid. Check the spelling and try again." };
  if (typed) cands.push({ c: typed, source: "code", redemptionId: null });
  const autos = await query<Loaded>(`${SELECT} WHERE c.auto_apply = 1 AND c.status = 'active' AND c.deleted_at IS NULL AND FIND_IN_SET('shop_order', c.scopes) > 0 ORDER BY c.priority, c.id LIMIT 20`, [], args.conn);
  for (const a of autos) if (!typed || a.id !== typed.id) cands.push({ c: a, source: "auto", redemptionId: null });
  if (!cands.length) return null;
  const r = await combine(cands, { user: args.user, scope: "shop_order", base: args.subtotal, lines: args.lines, state: args.state, conn: args.conn });
  if (typed && !r.lines.some((l) => l.couponId === typed.id)) return { ok: false, error: r.skipped.find((s) => s.code === typed.code)?.error ?? "That code can't be used here." };
  if (!r.lines.length) return null; // auto campaigns that don't apply stay silent
  return { ok: true, codes: r.lines.map((l) => l.code), couponIds: r.lines.map((l) => l.couponId), discount: r.discount, label: r.lines.map((l) => l.code).join(" + ") };
}

/** Inside the order transaction: record each coupon as applied for this order and bump its counter (guarded by the usage limit). */
export async function recordShopRedemptions(conn: PoolConnection, user: Who, orderId: number, couponIds: number[], totalDiscount: number, subtotal: number) {
  let remaining = totalDiscount;
  for (const [i, id] of couponIds.entries()) {
    const c = await one<Loaded>(`${SELECT} WHERE c.id = ? FOR UPDATE`, [id], conn);
    if (!c) continue;
    // split the discount per coupon in the same order it was applied (approximation for reporting: first coupons first)
    const share = i === couponIds.length - 1 ? remaining : round2(Math.min(remaining, c.kind === "flat" ? Number(c.value) : (subtotal * Number(c.value)) / 100));
    remaining = round2(remaining - share);
    const bumped = await exec("UPDATE sky_coupons SET used_count = used_count + 1 WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)", [id], conn);
    if (!bumped.affectedRows) throw new Error("coupon-exhausted");
    const owner = c.owner_role && c.owner_id ? [c.owner_role, c.owner_id, round2(((subtotal - totalDiscount) * Number(c.owner_percent ?? 0)) / 100)] : [null, null, 0];
    await exec(
      `INSERT INTO sky_coupon_redemptions (coupon_id, user_role, user_id, scope, ref, status, source, base_amount, discount, order_id, owner_role, owner_id, commission, applied_at)
       VALUES (?,?,?,?,?, 'applied', 'code', ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE status = 'applied'`,
      [id, user?.role ?? "guest", user?.id ?? 0, "shop_order", `order:${orderId}`, subtotal, share, orderId, ...owner],
      conn,
    );
  }
}

