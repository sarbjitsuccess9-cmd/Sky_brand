import { NextResponse } from "next/server";
import { booksContext } from "@/features/books/owner";
import { getBooksFile, readBooksFile } from "@/features/books/filings";

// Private filing papers and acknowledgements: only the owner of the books, or Sky staff with the Finance permission.
export const dynamic = "force-dynamic";
const deny = () => new NextResponse("Not found", { status: 404 });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const fid = Number((await ctx.params).id);
  if (!fid) return deny();
  const a = await booksContext("view");
  if (!a) return deny();
  const f = await getBooksFile(fid);
  if (!f) return deny();
  if (!a.isStaff && !(f.owner_role === a.owner.role && f.owner_id === a.owner.id)) return deny();
  const buf = await readBooksFile(f);
  if (!buf) return deny();
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": f.mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${f.name.replace(/[^\w.\- ]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
