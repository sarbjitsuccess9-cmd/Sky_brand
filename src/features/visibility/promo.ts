import "server-only";
import { exec, one, query } from "@/lib/db";
import { PLAN_RANK, type PlanTier } from "@/features/home/planRank";
import { getRankSettings } from "./settings";
import { PLAN_TIERS } from "./scoring";
import { listPromoPrices, type PriceRow } from "./queries";
import type { RankSettings } from "./types";

// Buying highlight placements. Price = ₹/day of the slot × location multiplier × days; the plan's free highlight days
// each month come off first. The browser never sends a price: quotePromotion() is the only place money is computed.
export type Owner = { role: "entrepreneur" | "vendor" | "retailer"; id: number };
export type PromoInput = { targetType: "brand" | "product" | "course"; targetId: number; slot: string; scope: "global" | "category" | "state" | "city" | "country"; scopeValue: string; days: number };
export type PromoQuote = { ok: true; price: PriceRow; multiplier: number; perDay: number; days: number; freeDays: number; payable: number; gross: number } | { ok: false; error: string };

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function ownerPlan(o: Owner): Promise<PlanTier> {
  let rank = 1;
  if (o.role === "entrepreneur") {
    const r = await one<{ p: string | null }>("SELECT LOWER(COALESCE(NULLIF(sky_plan, ''), subscription_plan)) AS p FROM eb_vendor_list WHERE id = ?", [o.id]);
    rank = PLAN_RANK[r?.p ?? ""] ?? 1;
  } else if (o.role === "retailer") {
    const r = await one<{ t: string | null }>("SELECT subscription_type AS t FROM b_vendor_list WHERE id = ?", [o.id]);
    rank = r?.t === "enterprise" ? 5 : r?.t === "premium" ? 3 : 1;
  } else {
    const r = await one<{ p: string | null }>("SELECT plans AS p FROM vendor_list WHERE id = ?", [o.id]);
    rank = Math.min(6, Math.max(1, Number(r?.p) || 1));
  }
  return PLAN_TIERS[Math.min(6, Math.max(1, rank)) - 1]!;
}

/** Free highlight days still unused this calendar month. */
export async function freeDaysLeft(o: Owner, s: RankSettings): Promise<{ plan: PlanTier; included: number; left: number }> {
  const plan = await ownerPlan(o);
  const included = Number(s.planFreeDays[plan] ?? 0);
  const used = await one<{ d: number }>("SELECT COALESCE(SUM(free_days), 0) AS d FROM sky_promotions WHERE owner_role = ? AND owner_id = ? AND status <> 'cancelled' AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')", [o.role, o.id]);
  return { plan, included, left: Math.max(0, included - Number(used?.d ?? 0)) };
}

/** Does this product / course belong to the buyer? (Brand = themselves.) */
export async function ownsTarget(o: Owner, t: Pick<PromoInput, "targetType" | "targetId">): Promise<boolean> {
  if (t.targetType === "brand") return true;
  if (t.targetType === "course") return false; // courses are Sky Academy's own; businesses don't own any yet
  const col = o.role === "entrepreneur" ? "eb_vendor_id" : o.role === "retailer" ? "b_vendor_id" : "vendor_id";
  return !!(await one(`SELECT id FROM product_list WHERE id = ? AND ${col} = ? AND delete_flag = 0`, [t.targetId, o.id]));
}

export async function quotePromotion(o: Owner, i: PromoInput): Promise<PromoQuote> {
  const [s, prices] = await Promise.all([getRankSettings(), listPromoPrices(true)]);
  const price = prices.find((p) => p.slot === i.slot);
  if (!price || !price.target_types.split(",").includes(i.targetType)) return { ok: false, error: "That placement isn't available for this." };
  if (!Number.isInteger(i.days) || i.days < price.min_days || i.days > price.max_days) return { ok: false, error: `Choose between ${price.min_days} and ${price.max_days} days.` };
  if (i.scope === "category" && !(await one("SELECT id FROM category_list WHERE id = ? AND delete_flag = 0", [Number(i.scopeValue)]))) return { ok: false, error: "Pick a category." };
  if ((i.scope === "state" || i.scope === "city" || i.scope === "country") && !i.scopeValue.trim()) return { ok: false, error: `Tell us which ${i.scope}.` };
  const multiplier = Number(s.scopeMultipliers[i.scope] ?? 1);
  const perDay = round2(Number(price.price_per_day) * multiplier);
  const free = await freeDaysLeft(o, s);
  const freeDays = Math.min(i.days, free.left);
  return { ok: true, price, multiplier, perDay, days: i.days, freeDays, gross: round2(perDay * i.days), payable: round2(perDay * (i.days - freeDays)) };
}

/** Typical views per day for this target — the basis of the "estimated reach" shown before buying. */
export async function dailyViews(o: Owner, t: Pick<PromoInput, "targetType" | "targetId">): Promise<number> {
  const col = o.role === "entrepreneur" ? "eb_vendor_id" : o.role === "retailer" ? "b_vendor_id" : "vendor_id";
  const r = t.targetType === "product"
    ? await one<{ v: number }>("SELECT (month_views + week_views + today_views) / 38 AS v FROM product_list WHERE id = ? AND " + col + " = ?", [t.targetId, o.id])
    : await one<{ v: number }>(`SELECT COALESCE(SUM(month_views + week_views + today_views), 0) / 38 AS v FROM product_list WHERE ${col} = ? AND delete_flag = 0`, [o.id]);
  return Math.max(0, Number(r?.v ?? 0));
}

/** Turns a paid (or fully free) promotion into a live highlight. Safe to call twice. */
export async function activatePromotion(promotionId: number, paymentId: number | null): Promise<boolean> {
  const claimed = await exec("UPDATE sky_promotions SET status = 'active', payment_id = ?, starts_at = NOW(), ends_at = NOW() + INTERVAL days DAY WHERE id = ? AND status = 'pending_payment'", [paymentId, promotionId]);
  if (!claimed.affectedRows) return false;
  const p = await one<{ owner_role: string; owner_id: number; target_type: string; target_id: number; slot: string; scope: string; scope_value: string; weight: number; starts_at: string; ends_at: string }>("SELECT * FROM sky_promotions WHERE id = ?", [promotionId]);
  if (!p) return false;
  const brand = p.target_type === "brand";
  const h = await exec(
    `INSERT INTO sky_highlights (target_type, target_role, target_id, scope, scope_value, slot, weight, label, note, starts_at, ends_at, source, owner_role, owner_id, promotion_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Sponsored', ?, ?, ?, 'ad_campaign', ?, ?, ?)`,
    [p.target_type, brand ? p.owner_role : "", brand ? p.owner_id : p.target_id, p.scope, p.scope === "global" ? "" : p.scope_value, p.slot, p.weight, `Campaign #${promotionId}`, p.starts_at, p.ends_at, p.owner_role, p.owner_id, promotionId],
  );
  await exec("UPDATE sky_promotions SET highlight_id = ? WHERE id = ?", [h.insertId, promotionId]);
  return true;
}

export async function expirePromotions() {
  await exec("UPDATE sky_promotions SET status = 'expired' WHERE status = 'active' AND ends_at < NOW()");
}

export type MyProduct = { id: number; name: string; dv: number };
export async function myProducts(o: Owner): Promise<MyProduct[]> {
  const col = o.role === "entrepreneur" ? "eb_vendor_id" : o.role === "retailer" ? "b_vendor_id" : "vendor_id";
  return query<MyProduct>(`SELECT id, SUBSTRING(name, 1, 70) AS name, (month_views + week_views + today_views) / 38 AS dv FROM product_list WHERE ${col} = ? AND delete_flag = 0 AND status = 1 ORDER BY total_views DESC LIMIT 200`, [o.id]);
}
