import { env } from "@/lib/env";
import { placeholderResponse, readPublicFile } from "@/lib/legacyFiles";

// Images saved by the old PHP app (e.g. "uploads/products/6.png") — served from LEGACY_PUBLIC_DIR.
export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  return (await readPublicFile(env.legacyPublicDir, parts)) ?? placeholderResponse();
}
