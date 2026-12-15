import "server-only";
import { exec, query } from "@/lib/db";

/** Key/value settings of the staff v2 module (table sky_staffv2_settings, seeded in 110). Cached for a few seconds. */
const DEFAULTS: Record<string, string> = {
  hours_enforce: "1", hours_warn_min: "10", sla_chat_first_min: "5", sla_chat_resolve_min: "240", team_weight: "30", at_risk_score: "60", auto_escalate: "1",
  backup_keep_days: "90", dual_control: "0", break_glass_minutes: "60", twofa_grace_days: "7", attendance_grace_min: "15",
};
let cache: { at: number; map: Record<string, string> } | null = null;

export async function allSettings(): Promise<Record<string, string>> {
  if (cache && Date.now() - cache.at < 8000) return cache.map;
  const rows = await query<{ k: string; v: string }>("SELECT k, v FROM sky_staffv2_settings").catch(() => []);
  const map = { ...DEFAULTS };
  for (const r of rows) map[r.k] = r.v;
  cache = { at: Date.now(), map };
  return map;
}
export async function setting(k: string): Promise<string> {
  return (await allSettings())[k] ?? DEFAULTS[k] ?? "";
}
export async function settingNum(k: string): Promise<number> {
  const n = Number(await setting(k));
  return Number.isFinite(n) ? n : Number(DEFAULTS[k] ?? 0);
}
export async function settingOn(k: string): Promise<boolean> {
  return (await setting(k)) === "1";
}
export async function saveSetting(k: string, v: string) {
  await exec("INSERT INTO sky_staffv2_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [k, v.slice(0, 500)]);
  cache = null;
}
export const SETTING_KEYS = Object.keys(DEFAULTS);
