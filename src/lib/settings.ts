import "server-only";
import { cache } from "react";
import { query } from "./db";
import { memo } from "./memo";

// Key/value site settings from the `settings` table (editable in Admin → Settings).
// Shared in-process cache (30 s TTL); any write to `settings` through src/lib/db.ts drops it at once (see src/lib/memo.ts).
export const getSettings = cache(async (): Promise<Record<string, string>> =>
  memo("settings:all", 30_000, async () => {
    const rows = await query<{ key: string; value: string | null }>("SELECT `key`, `value` FROM settings");
    return Object.fromEntries(rows.map((r) => [r.key, r.value ?? ""]));
  }, ["settings"]));

export async function getSetting(key: string, fallback = ""): Promise<string> {
  const all = await getSettings();
  return all[key] ?? fallback;
}

export async function freeTrialMonths(): Promise<number> {
  const n = Number(await getSetting("free_trial_months", "3"));
  return Number.isFinite(n) && n >= 0 ? n : 3;
}
