import { env } from "@/lib/env";
import { uploadRoot } from "@/lib/storage";
import { placeholderResponse, readPublicFile } from "@/lib/legacyFiles";

// Serves files saved by lib/storage.ts; falls back to the old PHP project's uploads/ folder.
export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  return (
    (await readPublicFile(uploadRoot(), parts)) ??
    (await readPublicFile(env.legacyPublicDir, ["uploads", ...parts])) ??
    placeholderResponse()
  );
}
