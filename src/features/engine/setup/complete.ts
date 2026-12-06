// Is this entrepreneur's business set up? Derived purely from data — no flag to forget to set.
// People who finished the /start wizard (or have a legacy profile) already satisfy every rule.
import { COUNTRIES, PLATFORMS } from "@/features/onboarding/data";

export type SetupRows = {
  business_name: string | null;
  business_category: string | null;
  business_subcategory: string | null;
  business_preference: string | null;
  business_country: string | null;
  business_state: string | null;
  business_city: string | null;
  mobile: string | null;
  profile_image: string | null;
  modules: number; // active user_modules rows
};

export const SETUP_STEPS = [
  { key: "idea", label: "Your idea" },
  { key: "type", label: "Business type" },
  { key: "brand", label: "Brand" },
  { key: "where", label: "Where" },
  { key: "platforms", label: "How you sell" },
  { key: "phone", label: "Your phone" },
] as const;
export type SetupKey = (typeof SETUP_STEPS)[number]["key"];

export function parsePreference(raw: unknown): { idea?: string; platforms?: string[]; typeKey?: string | null; businessType?: string | null; source?: string } {
  try {
    const j = typeof raw === "string" ? JSON.parse(raw) : raw; // the driver may hand back an already-parsed object
    return j && typeof j === "object" ? (j as object) : {};
  } catch {
    return {};
  }
}

const has = (s: string | null | undefined, min = 1) => (s ?? "").trim().length >= min;

/** Which mandatory steps are already satisfied. */
export function setupDone(rows: SetupRows): Record<SetupKey, boolean> {
  const pref = parsePreference(rows.business_preference);
  return {
    idea: has(rows.business_subcategory, 3) || has(pref.idea, 3),
    type: has(rows.business_category),
    brand: has(rows.business_name, 2),
    where: has(rows.business_country) && has(rows.business_state),
    // A pick counts even when it adds no business module (e.g. Networking / MLM has none).
    platforms: rows.modules > 0 || (pref.platforms ?? []).some((k) => PLATFORMS.some((x) => x.key === k)),
    phone: (rows.mobile ?? "").replace(/\D/g, "").length >= 8,
  };
}

export function isSetupComplete(_me: { id: number } | null, rows: SetupRows): boolean {
  return Object.values(setupDone(rows)).every(Boolean);
}

/** Platform keys already implied by the saved preference, falling back to []. */
export function savedPlatforms(rows: SetupRows): string[] {
  const p = parsePreference(rows.business_preference).platforms ?? [];
  return p.filter((k) => PLATFORMS.some((x) => x.key === k));
}
export function savedCountryCode(rows: SetupRows): string {
  return COUNTRIES.find((c) => c.name.toLowerCase() === (rows.business_country ?? "").toLowerCase())?.code ?? "IN";
}
