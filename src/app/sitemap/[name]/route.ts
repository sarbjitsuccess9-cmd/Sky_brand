import { xmlEsc } from "@/features/seo/site";
import { entryXml, KINDS, sitemapEntries, type Kind } from "@/features/seo/sitemapData";

export const dynamic = "force-dynamic";

// /sitemap/<kind>-<n>.xml  (≤ 5,000 URLs each). Images and videos use the Google image / video sitemap extensions.
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const m = (await params).name.match(/^([a-z]+)-(\d{1,4})\.xml$/);
  if (!m || !(KINDS as readonly string[]).includes(m[1]!)) return new Response("Not found", { status: 404 });
  const entries = await sitemapEntries(m[1] as Kind, Number(m[2]));
  if (!entries.length && Number(m[2]) > 1) return new Response("Not found", { status: 404 });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">${entries.map((e) => entryXml(e, xmlEsc)).join("")}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
}
