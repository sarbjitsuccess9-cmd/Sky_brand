export const dynamic = "force-dynamic";

// Serves /<SEO_INDEXNOW_KEY>.txt (rewritten here by next.config.ts): the IndexNow ownership proof is the key itself.
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = process.env.SEO_INDEXNOW_KEY ?? "";
  if (!key || (await params).key !== key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
