import "server-only";
import { cache } from "react";
import { exec, one, query } from "@/lib/db";
import { invalidate, memo } from "@/lib/memo";

/**
 * FEATURE SWITCHES — `sky_feature_flags`, edited at /admin/flags.
 *   import { flag } from "@/features/admin/flags";
 *   if (await flag("market_chart")) { … }
 * `flag(key, fallback)` returns the switch (fallback — default false — when the key does not exist or the table is missing). Results are
 * cached for a few seconds in memory, and the cache is cleared at once when a switch is changed in this server process.
 * Register a new switch from your migration/seed:  INSERT IGNORE INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES (...)
 */
export type FeatureFlag = { flag_key: string; label: string; description: string | null; enabled: number; scope: string; is_system: number; updated_by: number | null; updated_at: string };
export const FLAG_SCOPES = ["global", "customer", "engine", "seller", "network", "admin"] as const;

const TTL = 8_000;

// Shared in-process cache (8 s) built once per request; a write to sky_feature_flags (setFlag, a migration through this app)
// drops it immediately in this process and within ~2 s in the others (src/lib/memo.ts).
const load = cache(async (): Promise<Map<string, boolean>> => {
  try {
    const rows = await memo("flags:all", TTL, () => query<{ flag_key: string; enabled: number }>("SELECT flag_key, enabled FROM sky_feature_flags"), ["sky_feature_flags"]);
    return new Map(rows.map((r) => [r.flag_key, r.enabled === 1]));
  } catch {
    return new Map();
  }
});

export function clearFlagCache() {
  invalidate("sky_feature_flags");
}

export async function flag(key: string, fallback = false): Promise<boolean> {
  return (await load()).get(key) ?? fallback;
}

export async function listFlags(): Promise<FeatureFlag[]> {
  return query<FeatureFlag>("SELECT * FROM sky_feature_flags ORDER BY is_system DESC, scope, flag_key");
}

export async function getFlag(key: string): Promise<FeatureFlag | null> {
  return one<FeatureFlag>("SELECT * FROM sky_feature_flags WHERE flag_key = ?", [key]);
}

export async function setFlag(key: string, enabled: boolean, by: number | null): Promise<boolean> {
  const r = await exec("UPDATE sky_feature_flags SET enabled = ?, updated_by = ? WHERE flag_key = ?", [enabled ? 1 : 0, by, key]);
  clearFlagCache();
  return r.affectedRows > 0;
}
