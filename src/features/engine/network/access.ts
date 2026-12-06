import "server-only";
import { one } from "@/lib/db";

/** The driver may hand back the JSON column already parsed (object) or as text — accept both. */
export function readPreference(raw: unknown): { platforms?: unknown } & Record<string, unknown> {
  try {
    const v: unknown = typeof raw === "string" ? JSON.parse(raw || "{}") : raw;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * The MLM business builder is only for businesses that chose "Networking (MLM)" in the /start wizard or the setup steps
 * (eb_vendor_list.business_preference.platforms includes "network"), or that already run a programme.
 */
export async function wantsNetworking(ebVendorId: number): Promise<boolean> {
  const r = await one<{ business_preference: unknown }>("SELECT business_preference FROM eb_vendor_list WHERE id = ?", [ebVendorId]);
  const pref = readPreference(r?.business_preference);
  if (Array.isArray(pref.platforms) && pref.platforms.includes("network")) return true;
  const prog = await one("SELECT id FROM mlmbiz_programs WHERE eb_vendor_id = ? LIMIT 1", [ebVendorId]).catch(() => null);
  return Boolean(prog);
}
