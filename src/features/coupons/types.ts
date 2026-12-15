// Client-safe constants and helpers for coupons (no server-only imports here).
export const SCOPES = ["plan_purchase", "renewal", "shop_order", "course", "webinar", "ads_credit"] as const;
export type CouponScope = (typeof SCOPES)[number];
export const SCOPE_LABEL: Record<CouponScope, string> = {
  plan_purchase: "Plan purchases",
  renewal: "Plan renewals",
  shop_order: "Shop orders",
  course: "Courses",
  webinar: "Webinars",
  ads_credit: "Ad credit",
};

export const KINDS = ["percent", "flat", "free_days", "upgrade"] as const;
export type CouponKind = (typeof KINDS)[number];
export const KIND_LABEL: Record<CouponKind, string> = {
  percent: "Percent off",
  flat: "Flat amount off",
  free_days: "Free extra days",
  upgrade: "Free plan upgrade",
};

/** Scopes where the buyer is an entrepreneur paying for a plan (free days / upgrades only make sense here). */
export const PLAN_SCOPES: CouponScope[] = ["plan_purchase", "renewal"];

/** Which payment purpose belongs to which coupon scope (central hook in payments/server.ts). */
export const PURPOSE_SCOPE: Record<string, CouponScope> = {
  subscription_cycle: "plan_purchase",
  plan: "plan_purchase",
  plan_renewal: "renewal",
  course: "course",
  webinar: "webinar",
  ad_wallet: "ads_credit",
};

export const csv = (v: string | null | undefined): string[] => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const joinCsv = (v: string[]): string | null => {
  const a = [...new Set(v.map((s) => s.trim()).filter(Boolean))];
  return a.length ? a.join(",") : null;
};

export const normCode = (v: unknown): string => String(v ?? "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);

export type CouponRow = {
  id: number;
  code: string;
  title: string;
  description: string | null;
  kind: CouponKind;
  value: number;
  max_discount: number | null;
  min_amount: number;
  upgrade_plan: string | null;
  scopes: string;
  plan_ids: string | null;
  category_ids: string | null;
  product_ids: string | null;
  user_types: string | null;
  states: string | null;
  first_purchase_only: number;
  usage_limit: number | null;
  per_user_limit: number;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  stackable: number;
  stack_group: string | null;
  priority: number;
  auto_apply: number;
  claim_required: number;
  owner_role: string | null;
  owner_id: number | null;
  owner_percent: number | null;
  campaign: string | null;
  variant: string | null;
  batch_id: number | null;
  status: "active" | "paused" | "archived";
  created_by: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

/** One-line description of what a coupon does, for lists and the buyer's price box. */
export function describeCoupon(c: Pick<CouponRow, "kind" | "value" | "max_discount" | "upgrade_plan">): string {
  const v = Number(c.value);
  if (c.kind === "percent") return `${v}% off${c.max_discount ? ` (up to ₹${Number(c.max_discount).toLocaleString("en-IN")})` : ""}`;
  if (c.kind === "flat") return `₹${v.toLocaleString("en-IN")} off`;
  if (c.kind === "free_days") return `${v} extra free day${v === 1 ? "" : "s"}`;
  return `Free upgrade to ${c.upgrade_plan ? c.upgrade_plan[0]!.toUpperCase() + c.upgrade_plan.slice(1) : "a higher plan"}`;
}

export type PriceLine = { couponId: number; redemptionId: number | null; code: string; title: string; text: string; discount: number; extraDays: number; upgradePlan: string | null; source: string };
export type PricedBasket = { base: number; discount: number; amount: number; gst: number; total: number; extraDays: number; upgradePlan: string | null; lines: PriceLine[]; error?: string };
