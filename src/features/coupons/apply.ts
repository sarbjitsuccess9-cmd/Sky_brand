import "server-only";
import { clientIp } from "@/lib/rateLimit";
import { one } from "@/lib/db";
import { cyclePrice, getSalePlan, isCycle } from "@/features/engine/billing/plan";
import { canStack, couponsOn, evaluate, getCouponByCode, logAttempt, mySavedCoupons, priceBasket, release, reserve, tooManyAttempts, type Who } from "./core";
import { PLAN_SCOPES, SCOPES, normCode, type CouponScope } from "./types";

// What the buyer's "Apply" button does: validates the code for this exact purchase, holds it, and checks it can live next to the others.
const PURPOSE_FOR: Record<CouponScope, string> = { plan_purchase: "subscription_cycle", renewal: "plan_renewal", shop_order: "", course: "course", webinar: "webinar", ads_credit: "ad_wallet" };

export const validRef = (scope: CouponScope, ref: string) => (PLAN_SCOPES.includes(scope) ? ref === "*" || /^[a-z0-9_]{2,30}:(monthly|halfyearly|yearly)$/.test(ref) : /^\d{1,12}$/.test(ref));

/** Price (before GST) of the thing a reservation is for, from the same place the payment will ask. */
export async function baseFor(scope: CouponScope, ref: string, user: NonNullable<Who>): Promise<{ base: number; planId?: string; gst: number } | null> {
  if (PLAN_SCOPES.includes(scope)) {
    const [planId, cycle] = ref.split(":");
    if (!planId || !isCycle(cycle) || user.role !== "entrepreneur") return null;
    const plan = await getSalePlan(planId);
    if (!plan || plan.contact_only || plan.plan_price <= 0) return null;
    return { base: cyclePrice(plan.plan_price, cycle).amount, planId, gst: 18 };
  }
  const purpose = PURPOSE_FOR[scope];
  if (!purpose) return null;
  const { HANDLERS } = await import("@/features/payments/fulfil");
  const q = await HANDLERS[purpose as keyof typeof HANDLERS]?.quote?.(ref, user);
  return q ? { base: q.amount, gst: q.gstPercent ?? 0 } : null;
}

export async function applyCode(user: NonNullable<Who>, scopeIn: string, ref: string, codeIn: string, state?: string | null): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const scope = SCOPES.find((s) => s === scopeIn);
  if (!scope || !validRef(scope, ref)) return { ok: false, error: "Something about this purchase looks off. Please refresh and try again." };
  if (!(await couponsOn())) return { ok: false, error: "Coupons are switched off right now." };
  const code = normCode(codeIn);
  if (!code) return { ok: false, error: "Type your code first." };
  const ip = await clientIp().catch(() => null);
  if (await tooManyAttempts(user, ip === "unknown" ? null : ip)) return { ok: false, error: "That's a lot of tries in a short time. Please wait a few minutes and try again." };

  const c = await getCouponByCode(code);
  if (!c) {
    await logAttempt({ code, user, scope, ok: false, reason: "unknown code", ip });
    return { ok: false, error: "That code isn't valid. Check the spelling and try again." };
  }
  const price = ref === "*" ? null : await baseFor(scope, ref, user);
  if (ref !== "*" && !price) return { ok: false, error: "This can't be priced right now." };
  const r = await evaluate(c, { user, scope, base: price?.base ?? 1e9, minBase: price?.base ?? 1e9, planId: price?.planId, state });
  if (!r.ok) {
    await logAttempt({ couponId: c.id, code, user, scope, ok: false, reason: r.error, ip });
    return { ok: false, error: r.error };
  }
  // stacking: every code already held must be able to live with this one
  const held = await mySavedCoupons(user, scope, ref);
  if (held.some((h) => h.id === c.id)) return { ok: true, message: `${c.code} is already applied.` };
  if (held.length) {
    const others = await Promise.all(held.map((h) => one<{ stackable: number; stack_group: string | null; code: string }>("SELECT stackable, stack_group, code FROM sky_coupons WHERE id = ?", [h.id])));
    const clash = others.find((o) => o && !canStack(o, c));
    if (clash) {
      const msg = `${c.code} can't be combined with ${clash.code}. Remove ${clash.code} first if you'd rather use this one.`;
      await logAttempt({ couponId: c.id, code, user, scope, ok: false, reason: "not stackable", ip });
      return { ok: false, error: msg };
    }
  }
  await reserve(user, scope, ref, c.id, "code");
  if (price) {
    const b = await priceBasket({ user, scope, ref, base: price.base, planId: price.planId, state, gstPercent: price.gst });
    const mine = b.lines.find((l) => l.couponId === c.id);
    if (!mine) {
      const mineRow = await one<{ id: number }>("SELECT id FROM sky_coupon_redemptions WHERE coupon_id = ? AND user_role = ? AND user_id = ? AND scope = ? AND ref = ?", [c.id, user.role, user.id, scope, ref]);
      if (mineRow) await release(user, mineRow.id);
      const why = b.skipped.find((s) => s.code === c.code)?.error ?? "That code can't be used here.";
      await logAttempt({ couponId: c.id, code, user, scope, ok: false, reason: why, ip });
      return { ok: false, error: why };
    }
  }
  await logAttempt({ couponId: c.id, code, user, scope, ok: true, ip });
  return { ok: true, message: `${c.code} applied.` };
}
