import "server-only";
import { cache } from "react";
import { query } from "@/lib/db";
import { memo } from "@/lib/memo";
import { CONFIG, CONFIG_KEYS, DEFAULTS, FLAG_KEYS, type AppConfig, type ConfigKey, type FlagKey } from "./schema";

/** All settings, validated; anything missing or invalid falls back to DEFAULTS. Cached per request. */
export const getAppConfig = cache(async (): Promise<AppConfig> => {
  // Parsed once and shared by every request for up to 30 s; Admin → App settings (a write to sky_app_config) drops it at once.
  try {
    return await memo("appconfig:parsed", 30_000, loadAppConfig, ["sky_app_config"]);
  } catch {
    return structuredClone(DEFAULTS);
  }
});

async function loadAppConfig(): Promise<AppConfig> {
  const out: AppConfig = structuredClone(DEFAULTS);
  let rows: { key: string; value: string }[] = [];
  try {
    rows = await query<{ key: string; value: string }>("SELECT `key`, `value` FROM sky_app_config");
  } catch {
    return out; // table not migrated yet → defaults
  }
  for (const r of rows) {
    if (!CONFIG_KEYS.includes(r.key as ConfigKey)) continue;
    const key = r.key as ConfigKey;
    try {
      const parsed = CONFIG[key].schema.safeParse(JSON.parse(r.value));
      if (!parsed.success) continue;
      if (key === "flags") out.flags = { ...out.flags, ...(parsed.data as Record<FlagKey, boolean>) };
      else (out as Record<string, unknown>)[key] = parsed.data;
    } catch {
      /* bad JSON → keep the default */
    }
  }
  return out;
}

export async function isFeatureOn(flag: FlagKey): Promise<boolean> {
  return (await getAppConfig()).flags[flag] !== false;
}

/** Raw rows for the admin editor. */
export async function listConfigRows(): Promise<{ key: ConfigKey; value: unknown; updated_at: string | null }[]> {
  const rows = await query<{ key: string; value: string; updated_at: string }>("SELECT `key`, `value`, updated_at FROM sky_app_config").catch(() => []);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const cfg = await getAppConfig();
  return CONFIG_KEYS.map((key) => ({ key, value: cfg[key], updated_at: byKey.get(key)?.updated_at ?? null }));
}

export { FLAG_KEYS };
