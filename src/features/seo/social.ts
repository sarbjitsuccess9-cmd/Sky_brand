import "server-only";
import { cache } from "react";
import { query } from "@/lib/db";
import { memo } from "@/lib/memo";

export type SocialHandle = { id: number; platform: string; label: string; url: string; handle: string | null; is_active: number; is_placeholder: number; sort_order: number };

/** Every handle row (admin). */
export const listAllHandles = cache(async (): Promise<SocialHandle[]> => {
  try {
    return await memo("seo:social_handles", 30_000, () => query<SocialHandle>("SELECT id, platform, label, url, handle, is_active, is_placeholder, sort_order FROM sky_social_handles ORDER BY sort_order, id"), ["sky_social_handles"]);
  } catch {
    return [];
  }
});

/** Handles that are real, active and not placeholders — used by the footer, Organization.sameAs, share cards and the app config. */
export async function getSocialHandles(): Promise<SocialHandle[]> {
  return (await listAllHandles()).filter((h) => h.is_active === 1 && h.is_placeholder === 0 && /^https?:\/\//i.test(h.url));
}
