// Lead generator & marketing hub — constants shared by server and client code (no server-only imports).
import { planAtLeast, planRank, type PlanTier } from "@/features/home/planRank";

export type MemberRole = "entrepreneur" | "vendor" | "retailer";

/** Free first month of the lead generator, counted from registration. */
export const FREE_MONTHS = 1;
/** Plan needed to keep using the lead generator after the free month (entrepreneurs). */
export const LEADGEN_MIN_PLAN: PlanTier = "summit";
/** Our agents create a missing ad profile for this much per platform (before GST). */
export const AD_PROFILE_FEE = 150;
export const AD_PROFILE_GST = 18;

export const AD_PLATFORMS = [
  { slug: "amazon_ads", name: "Amazon Ads", metrics: ["impressions", "clicks", "spend", "sales"], hint: "Past and active campaigns — impressions, clicks, spend, ACOS, sales." },
  { slug: "meta", name: "Facebook, Instagram & Click-to-WhatsApp", metrics: ["impressions", "reach", "clicks", "spend", "conversions"], hint: "Ad account insights — impressions, reach, spend, conversions." },
  { slug: "google_ads", name: "YouTube & Google Ads", metrics: ["impressions", "clicks", "spend", "conversions"], hint: "YouTube, Search and Display campaigns from your Google Ads account." },
] as const;
export type AdPlatformSlug = (typeof AD_PLATFORMS)[number]["slug"];
export const isAdPlatform = (s: string): s is AdPlatformSlug => AD_PLATFORMS.some((p) => p.slug === s);

/** Work our staff do for members. Free when the member's plan reaches `freeFrom` (sellers count as Ignite). */
export const SERVICES: Record<string, { label: string; freeFrom: PlanTier | null; price?: number }> = {
  platform_id: { label: "Platform ID creation & setup", freeFrom: "spark" },
  leadgen_setup: { label: "Lead-generation setup", freeFrom: "ignite" },
  documentation: { label: "Documentation", freeFrom: "spark" },
  supplier_sourcing: { label: "Supplier sourcing", freeFrom: "ascend" },
  website: { label: "Website creation", freeFrom: "spark" },
  ad_profile: { label: "Ad profile creation (per platform)", freeFrom: null, price: AD_PROFILE_FEE },
  other: { label: "Other help", freeFrom: "spark" },
};

/** Is this service included in the member's plan? Sellers (no subscription plan) are treated as Ignite. */
export function isFreeByPlan(kind: string, role: MemberRole, plan: string | null): boolean {
  const s = SERVICES[kind];
  if (!s || !s.freeFrom) return false;
  return role === "entrepreneur" ? planAtLeast(plan, s.freeFrom) : planRank("ignite") >= planRank(s.freeFrom);
}

/** *.skybrand.in labels nobody can claim. */
export const RESERVED_LABELS = new Set([
  "www", "app", "api", "admin", "engine", "seller", "store", "stores", "shop", "mail", "email", "support", "help", "blog", "login", "signup", "pay", "payments",
  "skybrand", "sky", "team", "staff", "cdn", "static", "assets", "media", "dev", "test", "staging", "demo", "ftp", "ns1", "ns2", "smtp", "status", "docs",
]);
export const SKY_DOMAIN = "skybrand.in";

export const labelOk = (s: string) => /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(s);

/** Does `url` belong to one of the platform's domains? '*' = any website. */
export function urlMatchesPlatform(url: string, domains: string): { ok: true; url: string } | { ok: false; error: string } {
  let u = url.trim();
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  let host: string;
  try {
    host = new URL(u).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return { ok: false, error: "That doesn't look like a web address." };
  }
  if (!host.includes(".")) return { ok: false, error: "That doesn't look like a web address." };
  if (domains.trim() === "*") return { ok: true, url: u };
  const allowed = domains.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
  if (allowed.some((d) => host === d || host.endsWith(`.${d}`))) return { ok: true, url: u };
  return { ok: false, error: `That link isn't on ${allowed.slice(0, 3).join(" / ")}. Paste your store's own link, or ask a representative to help.` };
}
