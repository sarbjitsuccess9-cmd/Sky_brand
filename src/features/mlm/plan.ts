import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { one } from "@/lib/db";

// Plan rules (mlm_plan_settings). Read by the engine and the member panel; edited in Admin → MLM network.
export type MlmPlan = {
  plan_key: string;
  label: string;
  plan_type: "binary" | "unilevel" | "matrix" | "hybrid";
  ratio: string;
  daily_cap: number | null;
  cap_rule: "carry" | "flush";
  direct_eligible: boolean;
  spill_eligible: boolean;
  placement: "auto" | "manual";
  example_left: number;
  example_right: number;
};

export const DEFAULT_PLAN: MlmPlan = {
  plan_key: "sky_binary", label: "Sky 1:1 Binary", plan_type: "binary", ratio: "1:1", daily_cap: null, cap_rule: "carry",
  direct_eligible: true, spill_eligible: true, placement: "auto", example_left: 800, example_right: 900,
};

export async function loadPlan(conn?: PoolConnection): Promise<MlmPlan> {
  try {
    const r = await one<Record<string, unknown>>("SELECT * FROM mlm_plan_settings WHERE is_active = 1 ORDER BY plan_key = 'sky_binary' DESC LIMIT 1", [], conn);
    if (!r) return DEFAULT_PLAN;
    return {
      plan_key: String(r.plan_key), label: String(r.label), plan_type: r.plan_type as MlmPlan["plan_type"], ratio: String(r.ratio ?? "1:1"),
      daily_cap: r.daily_cap == null ? null : Number(r.daily_cap), cap_rule: r.cap_rule === "flush" ? "flush" : "carry",
      direct_eligible: Boolean(Number(r.direct_eligible)), spill_eligible: Boolean(Number(r.spill_eligible)),
      placement: r.placement === "manual" ? "manual" : "auto", example_left: Number(r.example_left), example_right: Number(r.example_right),
    };
  } catch {
    return DEFAULT_PLAN; // table not migrated yet
  }
}
