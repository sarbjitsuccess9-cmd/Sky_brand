import "server-only";
import { query } from "@/lib/db";

// sky_seo_settings is a key/value table. Defaults live here so a fresh database works before anything is saved.
export const AI_BOTS = [
  { key: "bot_gptbot", ua: "GPTBot", label: "OpenAI GPTBot (model training)" },
  { key: "bot_oai_searchbot", ua: "OAI-SearchBot", label: "OpenAI search (ChatGPT search results)" },
  { key: "bot_chatgpt_user", ua: "ChatGPT-User", label: "ChatGPT browsing on a user's request" },
  { key: "bot_claudebot", ua: "ClaudeBot", label: "Anthropic ClaudeBot (model training)" },
  { key: "bot_claude_searchbot", ua: "Claude-SearchBot", label: "Anthropic search" },
  { key: "bot_claude_user", ua: "Claude-User", label: "Claude browsing on a user's request" },
  { key: "bot_perplexitybot", ua: "PerplexityBot", label: "Perplexity search index" },
  { key: "bot_perplexity_user", ua: "Perplexity-User", label: "Perplexity on a user's request" },
  { key: "bot_google_extended", ua: "Google-Extended", label: "Google Gemini / AI training control" },
  { key: "bot_applebot_extended", ua: "Applebot-Extended", label: "Apple AI training control" },
  { key: "bot_ccbot", ua: "CCBot", label: "Common Crawl" },
  { key: "bot_bytespider", ua: "Bytespider", label: "ByteDance" },
  { key: "bot_amazonbot", ua: "Amazonbot", label: "Amazon" },
  { key: "bot_meta_externalagent", ua: "meta-externalagent", label: "Meta AI" },
  { key: "bot_cohere_ai", ua: "cohere-ai", label: "Cohere" },
  { key: "bot_diffbot", ua: "Diffbot", label: "Diffbot" },
] as const;

export const SEO_DEFAULTS: Record<string, string> = {
  org_name: "Sky Brand",
  org_legal_name: "",
  org_description:
    "Sky Brand is an Indian marketplace and Business Engine: shop products and services, or start and run your own brand with a storefront, documents, leads, funding and learning in one place.",
  default_og_image: "/media/brand/og-image.jpg",
  twitter_handle: "",
  locale: "en-IN",
  languages: "en-IN",
  gsc_verification: "",
  bing_verification: "",
  ga_measurement_id: "",
  gtm_id: "",
  grievance_email: "",
  grievance_name: "",
  local_min_items: "3",
  local_min_city_items: "3",
  stale_days: "180",
  stale_min_views: "50",
  indexnow_enabled: "1",
  // robots.txt Content-Signal line (contentsignals.org): what crawlers may do with the content. Same allow-all stance as the AI-bot rows below;
  // set "search=yes, ai-input=yes, ai-train=no" here to keep search + AI answers but opt out of model training.
  content_signal: "search=yes, ai-input=yes, ai-train=yes",
  ...Object.fromEntries(AI_BOTS.map((b) => [b.key, "allow"])),
};

let cache: { at: number; data: Record<string, string> } | null = null;

/** All SEO settings with defaults, cached in-process for 30 s. */
export async function getSeoSettings(): Promise<Record<string, string>> {
  if (cache && Date.now() - cache.at < 30_000) return cache.data;
  let rows: { setting_key: string; setting_value: string | null }[] = [];
  try {
    rows = await query("SELECT setting_key, setting_value FROM sky_seo_settings");
  } catch {
    rows = []; // table missing before migration 079
  }
  const data = { ...SEO_DEFAULTS };
  for (const r of rows) if (r.setting_value !== null && r.setting_value !== "") data[r.setting_key] = r.setting_value;
  cache = { at: Date.now(), data };
  return data;
}

export const clearSeoCache = () => {
  cache = null;
};

export async function seoNum(key: string, fallback: number): Promise<number> {
  const n = Number((await getSeoSettings())[key]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}
