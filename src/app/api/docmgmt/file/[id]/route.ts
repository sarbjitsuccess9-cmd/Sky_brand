import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { can } from "@/features/admin/access";
import { fileForAccess } from "@/features/docmgmt/queries";
import { readCaseFile } from "@/features/docmgmt/files";

// Private case papers: only the client who owns the case, staff with the Documents permission, or the professional the case is assigned to.
export const dynamic = "force-dynamic";
const deny = () => new NextResponse("Not found", { status: 404 });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const fid = Number(id);
  if (!fid) return deny();
  const s = await getSession();
  if (!s) return deny();
  const f = await fileForAccess(fid);
  if (!f) return deny();
  let allowed = false;
  if (s.role === "admin") allowed = await can("documents", "view");
  else if (s.role === "pro") allowed = f.assignee_kind === "pro" && f.assignee_id === s.uid;
  else allowed = s.role === f.client_role && s.uid === f.client_id && f.is_current === 1;
  if (!allowed) return deny();
  const buf = await readCaseFile(f.stored_path);
  if (!buf) return deny();
  const safe = f.original_name.replace(/[^\w.\- ]/g, "_");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `inline; filename="${safe}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
