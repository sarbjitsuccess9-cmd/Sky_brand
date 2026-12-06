import "server-only";
import { getSettings } from "@/lib/settings";
import { getSeoSettings } from "./settings";
import { siteUrl } from "./site";

/** Values substituted for {{company}}, {{support_email}} … inside sky_pages text. */
export async function pageTokens(effective?: string | null): Promise<Record<string, string>> {
  const [s, seo] = await Promise.all([getSettings(), getSeoSettings()]);
  const email = s.support_email || "support@skybrand.in";
  return {
    company: seo.org_legal_name || seo.org_name,
    brand: seo.org_name,
    site: siteUrl(),
    support_email: email,
    support_phone: s.support_phone || "+91 80 4718 2026",
    grievance_email: seo.grievance_email || email,
    grievance_name: seo.grievance_name || "Grievance Officer",
    effective_date: effective ? new Date(effective).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "",
  };
}
