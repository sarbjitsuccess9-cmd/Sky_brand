import type { MetadataRoute } from "next";
import { AI_BOTS, getSeoSettings } from "@/features/seo/settings";
import { siteUrl } from "@/features/seo/site";

export const dynamic = "force-dynamic";

// Private areas stay out of every crawler's reach; AI-crawler policy per bot comes from Admin → SEO → Settings.
const PRIVATE = ["/engine", "/seller", "/admin", "/network", "/franchise", "/pro", "/api/", "/account", "/checkout", "/cart", "/login", "/signup", "/forgot", "/reset", "/i/", "/ads/go/", "/track", "/learn/my", "/uploads/private", "/c/", "/rate/", "/offline", "/webinars/host", "/opportunities/mine", "/opportunities/track", "/staff/"];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const s = await getSeoSettings();
  const rules: MetadataRoute.Robots["rules"] = [{ userAgent: "*", allow: "/", disallow: PRIVATE }];
  for (const b of AI_BOTS) {
    rules.push(s[b.key] === "deny" ? { userAgent: b.ua, disallow: "/" } : { userAgent: b.ua, allow: "/", disallow: PRIVATE });
  }
  return { rules, sitemap: `${siteUrl()}/sitemap.xml`, host: siteUrl() };
}
