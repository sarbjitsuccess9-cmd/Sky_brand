import { env } from "@/lib/env";
import { uploadRoot } from "@/lib/storage";
import { placeholderResponse, readPublicFile } from "@/lib/legacyFiles";

// Serves files saved by lib/storage.ts; falls back to the old PHP project's uploads/ folder.
export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  if (parts[0] === "pdfdesigner") return new Response("Not found", { status: 404 }); // PDF designer files are owner-only: /api/pdfdesigner/assets/:id/file
  try {
    return (
      (await readPublicFile(uploadRoot(), parts)) ??
      (await readPublicFile(env.legacyPublicDir, ["uploads", ...parts])) ??
      placeholderResponse()
    );
  } catch {
    // Malformed percent-encoding or an unreadable path must never surface as a 500.
    return new Response("Not found", { status: 404 });
  }
}
