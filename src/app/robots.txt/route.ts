import { AI_BOTS, getSeoSettings } from "@/features/seo/settings";
import { siteUrl } from "@/features/seo/site";

export const dynamic = "force-dynamic";

// robots.txt as a route (not robots.ts) so it can carry the Content-Signal line, which the metadata API cannot express.
// Private areas stay out of every crawler's reach; the AI-crawler policy per bot and the Content-Signal come from Admin → SEO → Settings.
const PRIVATE = ["/engine", "/seller", "/admin", "/network", "/franchise", "/pro", "/api/", "/account", "/checkout", "/cart", "/login", "/signup", "/forgot", "/reset", "/i/", "/ads/go/", "/track", "/booking/", "/learn/my", "/uploads/private", "/c/", "/rate/", "/offline", "/webinars/host", "/opportunities/mine", "/opportunities/track", "/staff/"];
// /api/mcp and /api/md are for agents on purpose; every other /api/ path stays disallowed.
const ALLOW_API = ["/api/mcp", "/api/md"];

export async function GET() {
  const s = await getSeoSettings();
  const signal = /^[a-z-]+=(yes|no)(\s*,\s*[a-z-]+=(yes|no))*$/i.test((s.content_signal ?? "").trim()) ? s.content_signal.trim() : "";
  const group = (ua: string, deny: boolean) => [
    `User-agent: ${ua}`,
    ...(signal && !deny ? [`Content-Signal: ${signal}`] : []),
    ...(deny ? ["Disallow: /"] : ["Allow: /", ...ALLOW_API.map((p) => `Allow: ${p}`), ...PRIVATE.map((p) => `Disallow: ${p}`)]),
  ].join("\n");
  const out = [
    group("*", false),
    ...AI_BOTS.map((b) => group(b.ua, s[b.key] === "deny")),
    `Host: ${siteUrl()}`,
    `Sitemap: ${siteUrl()}/sitemap.xml`,
  ].join("\n\n") + "\n";
  return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" } });
}
