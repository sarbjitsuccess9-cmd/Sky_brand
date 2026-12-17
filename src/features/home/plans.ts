import "server-only";
import { query } from "@/lib/db";
import { memo } from "@/lib/memo";
import { parseFeatures } from "@/lib/format";
import type { PlanMatrix } from "./planRows";

// Business Engine plans = subscription_plans (name, price, features — shared with the PHP app)
// + sky_plan_details (tagline, free months, badge, comparison matrix). Seeded in db/seeds/031_plans.sql.
export type Plan = {
  id: number;
  plan_id: string;
  plan_name: string;
  plan_duration_months: number;
  plan_price: number;
  features: string[];
  tagline: string;
  free_months: number;
  badge: string | null;
  is_featured: boolean;
  contact_only: boolean;
  matrix: PlanMatrix;
};

type Row = {
  id: number;
  plan_id: string;
  plan_name: string;
  plan_duration_months: number;
  plan_price: number | string;
  plan_features: unknown;
  tagline?: string | null;
  free_months?: number | null;
  badge?: string | null;
  is_featured?: number | null;
  contact_only?: number | null;
  matrix?: string | null;
};

function parseMatrix(raw: string | null | undefined): PlanMatrix {
  if (!raw) return {};
  try {
    const m: unknown = JSON.parse(raw);
    return m && typeof m === "object" && !Array.isArray(m) ? (m as PlanMatrix) : {};
  } catch {
    return {};
  }
}

const toPlan = (r: Row): Plan => ({
  id: r.id,
  plan_id: r.plan_id,
  plan_name: r.plan_name,
  plan_duration_months: Number(r.plan_duration_months) || 1,
  plan_price: Number(r.plan_price) || 0,
  features: parseFeatures(r.plan_features),
  tagline: r.tagline ?? "",
  free_months: Number(r.free_months ?? 0),
  badge: r.badge ?? null,
  is_featured: Boolean(r.is_featured),
  contact_only: Boolean(r.contact_only),
  matrix: parseMatrix(r.matrix),
});

/** Active Business Engine plans in display order. Falls back to every active eb_vendor plan if details are missing. */
export async function listEnginePlans(): Promise<Plan[]> {
  // Shared in-process cache (30 s); an edit in Admin → Plans writes subscription_plans / sky_plan_details and drops it at once.
  return memo("plans:engine", 30_000, loadEnginePlans, ["subscription_plans", "sky_plan_details"]);
}

async function loadEnginePlans(): Promise<Plan[]> {
  let rows: Row[] = [];
  try {
    rows = await query<Row>(
      `SELECT s.id, s.plan_id, s.plan_name, s.plan_duration_months, s.plan_price, s.plan_features,
              d.tagline, d.free_months, d.badge, d.is_featured, d.contact_only, d.matrix
       FROM subscription_plans s JOIN sky_plan_details d ON d.plan_id = s.plan_id
       WHERE s.plan_type = 'eb_vendor' AND s.is_active = 1
       ORDER BY d.sort_order, s.plan_price`,
    );
  } catch {
    rows = []; // sky_plan_details not migrated yet
  }
  if (!rows.length) {
    rows = await query<Row>(
      `SELECT id, plan_id, plan_name, plan_duration_months, plan_price, plan_features
       FROM subscription_plans WHERE plan_type = 'eb_vendor' AND is_active = 1 ORDER BY plan_price`,
    );
  }
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.plan_id) ? false : (seen.add(r.plan_id), true))).map(toPlan);
}

/**
 * eb_vendor_list.subscription_plan is a legacy ENUM the PHP app reads. Store the real plan in sky_plan and the closest
 * legacy value here. Pure function — safe to import anywhere on the server.
 */
export function legacyPlanEnum(planId: string): "starter" | "growth" | "accelerator" | "enterprise" {
  const map: Record<string, "starter" | "growth" | "accelerator" | "enterprise"> = {
    starter: "starter",
    growth: "growth",
    accelerator: "accelerator",
    enterprise: "enterprise",
    spark: "starter",
    ignite: "growth",
    ascend: "accelerator",
  };
  return map[planId] ?? "enterprise";
}

/** Name of any plan id (also old ones no longer on sale), for "your current plan". */
export async function planName(planId: string | null | undefined): Promise<string | null> {
  if (!planId) return null;
  const rows = await query<{ plan_name: string }>("SELECT plan_name FROM subscription_plans WHERE plan_id = ? LIMIT 1", [planId]);
  return rows[0]?.plan_name ?? null;
}
