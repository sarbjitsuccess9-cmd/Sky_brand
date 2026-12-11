import "server-only";
import { exec, one, query } from "@/lib/db";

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
let cache: { at: number; map: Map<string, boolean> } | null = null;

async function load(): Promise<Map<string, boolean>> {
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  try {
    const rows = await query<{ flag_key: string; enabled: number }>("SELECT flag_key, enabled FROM sky_feature_flags");
    cache = { at: Date.now(), map: new Map(rows.map((r) => [r.flag_key, r.enabled === 1])) };
  } catch {
    cache = { at: Date.now(), map: new Map() };
  }
  return cache.map;
}

export function clearFlagCache() {
  cache = null;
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
