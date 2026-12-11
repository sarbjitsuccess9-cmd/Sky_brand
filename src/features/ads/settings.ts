import "server-only";
import { exec, query } from "@/lib/db";

// Sky Ads settings (sky_ad_settings). Defaults live here so the module works before the seed runs.
export const AD_DEFAULTS = {
  min_topup: 500,
  max_topup: 500_000,
  gst_percent: 18,
  min_campaign_budget: 300,
  min_daily_budget: 100,
  click_dedupe_minutes: 60,
  click_burst_limit: 5,
  ctr_flag_percent: 35,
  low_balance_amount: 200,
  legacy_seller_ads: 1,
  skip_highlighted: 1,
};
export type AdSettings = typeof AD_DEFAULTS;
export const AD_SETTING_HELP: Record<keyof AdSettings, string> = {
  min_topup: "Smallest wallet top-up (₹, before GST)",
  max_topup: "Largest single wallet top-up (₹)",
  gst_percent: "GST added on wallet top-ups (%)",
  min_campaign_budget: "Smallest total campaign budget (₹)",
  min_daily_budget: "Smallest daily budget (₹)",
  click_dedupe_minutes: "Repeat clicks on one ad from one visitor inside this window are not charged (minutes)",
  click_burst_limit: "Clicks from one network on one ad in 10 minutes before they stop being charged and get flagged",
  ctr_flag_percent: "Flag a campaign whose click-through rate is higher than this % (needs 200+ views)",
  low_balance_amount: "Warn the advertiser when the wallet falls under this (₹)",
  legacy_seller_ads: "Also serve Seller Hub CPC campaigns in matching Sky Ads places (1 = yes, 0 = no)",
  skip_highlighted: "Do not show an ad for a brand or product that already has a live highlight there (1 = yes, 0 = no)",
};

let cache: { at: number; v: AdSettings } | null = null;
export async function getAdSettings(): Promise<AdSettings> {
  if (cache && Date.now() - cache.at < 8000) return cache.v;
  const v = { ...AD_DEFAULTS };
  try {
    for (const r of await query<{ setting_key: string; setting_value: string }>("SELECT setting_key, setting_value FROM sky_ad_settings")) {
      if (r.setting_key in v) {
        const n = Number(r.setting_value);
        if (Number.isFinite(n)) (v as Record<string, number>)[r.setting_key] = n;
      }
    }
  } catch {
    /* table missing → defaults */
  }
  cache = { at: Date.now(), v };
  return v;
}
export async function setAdSetting(key: keyof AdSettings, value: number) {
  await exec("INSERT INTO sky_ad_settings (setting_key, setting_value, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [key, String(value), AD_SETTING_HELP[key]]);
  cache = null;
}
