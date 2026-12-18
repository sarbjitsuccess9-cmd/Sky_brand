import { listProducts } from "@/features/catalog/queries";
import { getStoreBySlug } from "@/features/storefront/queries";
import { xmlEsc } from "@/features/seo/site";
import { storeAddress } from "@/lib/storeHost";

export const dynamic = "force-dynamic";

// Sitemap for one store on its own sub-domain: the store home + its product pages (all on that host, as search engines require).
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await getStoreBySlug(slug);
  if (!store || store.isSample) return new Response("Not found", { status: 404 });
  const base = storeAddress(slug);
  const products = await listProducts({ ebVendorId: store.ownerId, limit: 500, sort: "popular" }).catch(() => []);
  const urls = [`${base}/`, ...products.map((p) => `${base}/p/${p.id}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${xmlEsc(u)}</loc></url>`).join("")}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=1800" } });
}
