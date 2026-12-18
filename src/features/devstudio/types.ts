// Developer / Design Studio — client-safe types and constants (no server-only imports).
export const ASSET_KINDS = ["tokens", "css", "logo", "auth", "template", "sections", "custom"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const KIND_LABEL: Record<AssetKind, string> = {
  tokens: "Colours & tokens",
  css: "Custom CSS",
  logo: "Logo",
  auth: "Sign in / sign up",
  template: "Store designs",
  sections: "Store parts",
  custom: "Custom",
};

export const PLAN_CHOICES = ["spark", "ignite", "ascend", "summit", "titan", "empire"] as const;

export type DesignAsset = {
  id: number;
  asset_key: string;
  kind: AssetKind;
  title: string;
  description: string | null;
  lang: "json" | "css";
  default_code: string;
  current_code: string | null;
  is_paid: number;
  min_plan: string | null;
  audience: "site" | "store" | "both";
  status: "live" | "draft";
  version: number;
  updated_at: string | null;
};

export type DesignVersion = { id: number; version: number; code: string; note: string | null; saved_by: number | null; saved_at: string };

/** What is applied right now: the staff edit if there is one and it is live, otherwise the default. */
export const activeCode = (a: Pick<DesignAsset, "default_code" | "current_code" | "status">) => (a.current_code != null && a.status === "live" ? a.current_code : a.default_code);
export const isEdited = (a: Pick<DesignAsset, "current_code" | "default_code">) => a.current_code != null && a.current_code.trim() !== a.default_code.trim();
