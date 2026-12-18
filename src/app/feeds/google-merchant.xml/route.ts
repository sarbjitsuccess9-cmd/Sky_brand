import { buildMerchantFeed } from "@/features/seo/merchantFeed";

export const dynamic = "force-dynamic";

// Google Merchant Center product feed (see src/features/seo/merchantFeed.ts).
export async function GET() {
  try {
    const { xml, count } = await buildMerchantFeed();
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=7200", "X-Products": String(count) } });
  } catch {
    return new Response("Feed unavailable", { status: 503, headers: { "Retry-After": "300" } });
  }
}
