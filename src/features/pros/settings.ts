import "server-only";
import { query } from "@/lib/db";

// Platform rules for the partner network (Admin → Professionals → Rules). Reads are cached for a few seconds.
let cache: { at: number; map: Map<string, string> } | null = null;
async function load() {
  if (cache && Date.now() - cache.at < 8000) return cache.map;
  const rows = await query<{ skey: string; svalue: string }>("SELECT skey, svalue FROM sky_pro_settings").catch(() => []);
  cache = { at: Date.now(), map: new Map(rows.map((r) => [r.skey, r.svalue])) };
  return cache.map;
}
export const clearProSettings = () => { cache = null; };
export async function proSetting(key: string, fallback = ""): Promise<string> {
  return (await load()).get(key) ?? fallback;
}
export async function proNumber(key: string, fallback = 0): Promise<number> {
  const n = Number(await proSetting(key, String(fallback)));
  return Number.isFinite(n) ? n : fallback;
}
