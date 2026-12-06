import { getLlms } from "@/features/seo/llms";

export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(await getLlms(false), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
