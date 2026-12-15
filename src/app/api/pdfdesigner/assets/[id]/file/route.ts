import { NextResponse } from "next/server";
import { currentOwner } from "@/features/pdfdesigner/owner";
import { readAssetFile } from "@/features/pdfdesigner/service";

export const dynamic = "force-dynamic";
const deny = () => new NextResponse("Not found", { status: 404 });

// Only the owner of a picture / PDF can read it. (The same files are blocked from the public /uploads route.)
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const o = id ? await currentOwner() : null;
  if (!o) return deny();
  const f = await readAssetFile(o, id);
  if (!f) return deny();
  return new NextResponse(new Uint8Array(f.buf), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `inline; filename="${f.name.replace(/[^\w.\- ]/g, "_")}"`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
