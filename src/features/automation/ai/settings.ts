import "server-only";
import { exec, query } from "@/lib/db";
import type { ProviderId } from "./types";

// AI settings live in sky_ai_settings (key → value). API keys are NEVER stored here: they come from the environment
// (ANTHROPIC_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY). Optional base URLs (ANTHROPIC_BASE_URL …) allow a gateway or proxy.
export const AI_DEFAULTS = {
  provider: "none",
  anthropic_model: "claude-haiku-4-5",
  openai_model: "gpt-4o-mini",
  gemini_model: "gemini-2.0-flash",
  daily_budget_inr: "100",
  daily_call_cap: "500",
  max_tokens: "600",
  auto_reply_min_confidence: "0.8",
  auto_reply_max_per_chat: "3",
  inr_per_usd: "85",
} as const;
export type AiSettingKey = keyof typeof AI_DEFAULTS;

let cache: { at: number; map: Record<string, string> } | null = null;
export function clearAiSettingsCache() {
  cache = null;
}

export async function aiSettings(): Promise<Record<AiSettingKey, string>> {
  if (!cache || Date.now() - cache.at > 5000) {
    const rows = await query<{ setting_key: string; setting_value: string }>("SELECT setting_key, setting_value FROM sky_ai_settings").catch(() => []);
    cache = { at: Date.now(), map: Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value])) };
  }
  return { ...AI_DEFAULTS, ...cache.map } as Record<AiSettingKey, string>;
}

export async function saveAiSetting(key: AiSettingKey, value: string): Promise<void> {
  await exec("INSERT INTO sky_ai_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [key, value.slice(0, 500)]);
  clearAiSettingsCache();
}

export const num = (s: string, fallback: number) => {
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
};
export const providerKeyName = (p: ProviderId): string | null => ({ none: null, anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY", gemini: "GEMINI_API_KEY" })[p];
export const providerKey = (p: ProviderId): string => {
  const n = providerKeyName(p);
  return n ? (process.env[n] ?? "").trim() : "";
};
