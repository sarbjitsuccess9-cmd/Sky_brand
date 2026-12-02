// Result every admin server action returns. `ts` makes each result unique so the toast fires every time.
export type ActionResult = { ok: boolean; message: string; ts: number } | undefined;

// Current Business Engine plans first (db/seeds/031_plans.sql), then the older ones existing accounts may still be on.
export const PLANS = ["spark", "ignite", "ascend", "summit", "titan", "empire", "starter", "growth", "accelerator", "enterprise"] as const;
export type PlanId = (typeof PLANS)[number];

export const DOC_STATUSES = ["pending", "approved", "completed", "rejected"] as const;
export const DOC_TONE: Record<string, "warn" | "ok" | "brand" | "sale" | "muted"> = {
  pending: "warn",
  approved: "ok",
  completed: "brand",
  rejected: "sale",
};

export const LEAD_INTERESTS = ["seller", "distributor", "franchise", "white_label", "affiliate", "investor", "support", "other"] as const;
export const LEAD_STATUSES = ["new", "contacted", "closed"] as const;

export const MEETING_STATUSES = ["requested", "confirmed", "done", "cancelled"] as const;
export const MEETING_TONE: Record<string, "warn" | "ok" | "brand" | "sale" | "muted"> = {
  requested: "warn",
  confirmed: "brand",
  done: "ok",
  cancelled: "muted",
};

export const BANNER_ZONES = ["hero", "spotlight", "advert"] as const;
export const TUTORIAL_LEVELS = ["beginner", "intermediate", "advanced"] as const;
