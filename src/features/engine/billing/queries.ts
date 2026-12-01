import "server-only";
import { query } from "@/lib/db";
import { parseFeatures } from "@/lib/format";

export type Plan = { plan_id: string; plan_name: string; plan_duration_months: number; plan_price: number; features: string[] };

export async function listPlans(): Promise<Plan[]> {
  const rows = await query<{ plan_id: string; plan_name: string; plan_duration_months: number; plan_price: number; plan_features: string | null }>(
    "SELECT plan_id, plan_name, plan_duration_months, plan_price, plan_features FROM subscription_plans WHERE plan_type = 'eb_vendor' AND is_active = 1 ORDER BY plan_price",
  );
  const seen = new Set<string>();
  return rows
    .filter((r) => (seen.has(r.plan_id) ? false : (seen.add(r.plan_id), true)))
    .map((r) => ({ plan_id: r.plan_id, plan_name: r.plan_name, plan_duration_months: r.plan_duration_months, plan_price: Number(r.plan_price), features: parseFeatures(r.plan_features) }));
}

/** Plans this entrepreneur asked to switch to in the last 14 days (recorded as messages to the team). */
export async function recentPlanRequests(uid: number): Promise<string[]> {
  const rows = await query<{ body: string }>(
    "SELECT body FROM eb_messages WHERE user_id = ? AND sender = 'user' AND body LIKE 'Plan change request:%' AND created_at >= NOW() - INTERVAL 14 DAY",
    [uid],
  );
  return rows.map((r) => r.body.match(/\[(\w+)\]/)?.[1] ?? "").filter(Boolean);
}
