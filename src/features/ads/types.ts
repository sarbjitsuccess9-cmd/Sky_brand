// Client-safe shapes and constants for Sky Ads (no server imports). Docs: docs/modules/keywords-ads.md

export const PRICE_MODELS = ["cpm", "cpc", "flat_day"] as const;
export type PriceModel = (typeof PRICE_MODELS)[number];
export const MODEL_LABEL: Record<PriceModel, string> = { cpm: "per 1,000 views", cpc: "per click", flat_day: "per day" };
export const MODEL_NAME: Record<PriceModel, string> = { cpm: "Pay per 1,000 views", cpc: "Pay per click", flat_day: "Flat daily fee" };

export const AD_FORMATS = ["image", "video", "text"] as const;
export type AdFormat = (typeof AD_FORMATS)[number];

export const CAMPAIGN_STATUSES = ["draft", "pending", "approved", "paused", "rejected", "ended"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const STATUS_LABEL: Record<CampaignStatus, string> = { draft: "Draft", pending: "In review", approved: "Approved", paused: "Paused", rejected: "Not approved", ended: "Ended" };

/** Who owns an advertiser account. "external" = an outside business set up by staff. */
export const ADVERTISER_ROLES = ["entrepreneur", "vendor", "retailer", "pro", "external"] as const;
export type AdvertiserRole = (typeof ADVERTISER_ROLES)[number];
export const ROLE_LABEL: Record<string, string> = { entrepreneur: "Entrepreneur", vendor: "B2B seller", retailer: "Retail seller", pro: "Professional partner", external: "Outside business" };

/** Who sees the ad (viewer type) — used for targeting. "guest" = not signed in. */
export const VIEWER_ROLES = ["guest", "customer", "entrepreneur", "vendor", "retailer", "network", "franchise"] as const;
export const VIEWER_LABEL: Record<string, string> = { guest: "Visitors (not signed in)", customer: "Shoppers", entrepreneur: "Entrepreneurs", vendor: "B2B sellers", retailer: "Retail sellers", network: "Network members", franchise: "Franchise partners" };
export const PLAN_TIERS = ["spark", "ignite", "ascend", "summit", "titan", "empire"] as const;

export type Targeting = {
  keywords?: string[];
  categories?: number[];
  states?: string[];
  cities?: string[];
  roles?: string[];
  plans?: string[];
};
export const isTargeted = (t: Targeting) => Boolean(t.keywords?.length || t.categories?.length || t.states?.length || t.cities?.length || t.roles?.length || t.plans?.length);

export function parseTargeting(raw: string | null | undefined): Targeting {
  if (!raw) return {};
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 60) : []);
    return {
      keywords: list(j.keywords).map((x) => x.toLowerCase()),
      categories: list(j.categories).map(Number).filter((n) => Number.isInteger(n) && n > 0),
      states: list(j.states).map((x) => x.toLowerCase()),
      cities: list(j.cities).map((x) => x.toLowerCase()),
      roles: list(j.roles).map((x) => x.toLowerCase()),
      plans: list(j.plans).map((x) => x.toLowerCase()),
    };
  } catch {
    return {};
  }
}

/** What a reviewer ticks before approving. Every line must hold. */
export const POLICY_CHECKLIST: { key: string; label: string; hint: string }[] = [
  { key: "truthful", label: "Honest claims", hint: "No fake discounts, guaranteed income, or “#1” claims we cannot verify." },
  { key: "allowed", label: "Allowed business", hint: "Nothing illegal, adult, gambling, weapons, tobacco, or get-rich-quick schemes." },
  { key: "no_contact", label: "No phone numbers or e-mails in the ad", hint: "Customers reach businesses through Sky Brand chat, never directly." },
  { key: "landing", label: "The link works and matches the ad", hint: "It opens a Sky Brand page or a real, safe https page about the same offer." },
  { key: "rights", label: "Images and words are theirs to use", hint: "No stolen logos, celebrity faces, or competitor trademarks." },
  { key: "clear", label: "Readable and not misleading", hint: "Clear text, no fake buttons or system messages, no all-caps shouting." },
];

export type SlotRow = {
  slot_key: string;
  label: string;
  description: string | null;
  location: string;
  formats: string;
  width: number;
  height: number;
  price_model: PriceModel;
  price: number;
  max_ads: number;
  highlight_slot: string;
  is_active: number;
  sort_order: number;
};

export type AdvertiserRow = {
  id: number;
  ref_key: string;
  owner_role: AdvertiserRole;
  owner_id: number;
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  gstin: string | null;
  status: "active" | "suspended";
  trusted: number;
  balance: number;
  notes: string | null;
  created_at: string;
};

export type CampaignRow = {
  id: number;
  advertiser_id: number;
  advertiser_name: string;
  owner_role: string;
  name: string;
  slot_key: string;
  slot_label: string;
  format: AdFormat;
  headline: string;
  body: string;
  cta_label: string;
  image_path: string | null;
  video_path: string | null;
  link_url: string;
  target_type: "none" | "brand" | "product";
  target_role: string;
  target_id: number;
  price_model: PriceModel;
  rate: number;
  budget_total: number;
  daily_budget: number;
  start_date: string;
  end_date: string | null;
  freq_cap: number;
  targeting: string | null;
  status: CampaignStatus;
  pause_reason: string | null;
  reject_reason: string | null;
  reviewed_at: string | null;
  submitted_at: string | null;
  impressions: number;
  clicks: number;
  spend: number;
  created_at: string;
  today_spend: number;
};

export const ctr = (imp: number, clk: number) => (imp > 0 ? (clk / imp) * 100 : 0);
export const fmtRate = (model: PriceModel, rate: number) => `₹${Number(rate).toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${MODEL_LABEL[model]}`;

/** Letters/digits that look like a phone number or e-mail — ads may not contain direct contact details. */
export function containsContact(text: string): string | null {
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) return "an e-mail address";
  if (/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(text.replace(/[()]/g, ""))) return "a phone number";
  if (/\b\d{3,5}[\s-]\d{6,8}\b/.test(text)) return "a phone number";
  if (/whats\s?app\s*(me|at|on|:)?\s*\+?\d/i.test(text)) return "a WhatsApp number";
  return null;
}
