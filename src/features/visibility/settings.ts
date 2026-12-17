import "server-only";
import { cache } from "react";
import { exec, query } from "@/lib/db";
import { memo } from "@/lib/memo";
import { parseSettings } from "./scoring";
import type { Highlight, RankSettings } from "./types";

// Per-request cached reads of the ranking policy and of every live highlight (the highlight table is small by design).

const rawSettings = cache(async (): Promise<Record<string, string>> => {
  try {
    return await memo("rank:settings", 30_000, async () => {
      const rows = await query<{ setting_key: string; setting_value: string }>("SELECT setting_key, setting_value FROM sky_rank_settings");
      return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
    }, ["sky_rank_settings"]);
  } catch {
    return {}; // table missing (migration not applied yet): defaults keep the site working
  }
});

export const getRankSettings = cache(async (): Promise<RankSettings> => parseSettings(await rawSettings()));
export const getRawSettings = rawSettings;

export async function saveSetting(key: string, value: string, description?: string) {
  await exec(
    "INSERT INTO sky_rank_settings (setting_key, setting_value, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
    [key, value, description ?? null],
  );
}

/** Active highlights right now (window checked in SQL; scope/slot/target checked in scoring.ts). */
// Cached 10 s in-process (the start/end window is evaluated when it loads, so a highlight begins/ends within 10 s of its time);
// creating, editing or pausing one (a write to sky_highlights) drops the cache at once.
export const getActiveHighlights = cache(async (): Promise<Highlight[]> => {
  try {
    return await memo("rank:highlights", 10_000, () => query<Highlight>(
      `SELECT * FROM sky_highlights WHERE is_active = 1 AND (starts_at IS NULL OR starts_at <= NOW()) AND (ends_at IS NULL OR ends_at >= NOW())`,
    ), ["sky_highlights"]);
  } catch {
    return [];
  }
});
