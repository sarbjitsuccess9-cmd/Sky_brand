import "server-only";
import { query } from "@/lib/db";

export type SocialHandle = { id: number; platform: string; label: string; url: string; handle: string | null; is_active: number; is_placeholder: number; sort_order: number };

/** Every handle row (admin). */
export async function listAllHandles(): Promise<SocialHandle[]> {
  try {
    return await query<SocialHandle>("SELECT id, platform, label, url, handle, is_active, is_placeholder, sort_order FROM sky_social_handles ORDER BY sort_order, id");
  } catch {
    return [];
  }
}

/** Handles that are real, active and not placeholders — used by the footer, Organization.sameAs, share cards and the app config. */
export async function getSocialHandles(): Promise<SocialHandle[]> {
  return (await listAllHandles()).filter((h) => h.is_active === 1 && h.is_placeholder === 0 && /^https?:\/\//i.test(h.url));
}
