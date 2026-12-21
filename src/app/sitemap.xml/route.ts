import { absUrl, xmlEsc } from "@/features/seo/site";
import { sitemapIndex } from "@/features/seo/sitemapData";

export const dynamic = "force-dynamic";

// Sitemap index: one child sitemap per kind (products are chunked at 5,000 URLs).
export async function GET() {
  const items = await sitemapIndex();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items
    .map((i) => `<sitemap><loc>${xmlEsc(absUrl(`/sitemap/${i.name}.xml`))}</loc>${i.lastmod ? `<lastmod>${i.lastmod}</lastmod>` : ""}</sitemap>`)
    .join("")}</sitemapindex>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
}
