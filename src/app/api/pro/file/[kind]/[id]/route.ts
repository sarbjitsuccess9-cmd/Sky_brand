import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { one } from "@/lib/db";
import { can } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { readPrivate } from "@/features/pros/files";
import { deliverableAccess } from "@/features/pros/cases";

export const dynamic = "force-dynamic";

// Protected download for private partner files. kind = "deliverable" (the professional, the client the case belongs to, or staff with pros → view)
// or "kyc" (the professional who uploaded it, or staff with pros → edit). Never served from a public folder.
export async function GET(_req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await ctx.params;
  const s = await getSession();
  if (!s) return new NextResponse("Sign in first", { status: 401 });
  let stored: string | null = null; let name = "file"; let mime = "application/octet-stream";
  if (kind === "deliverable") {
    const d = await deliverableAccess(Number(id));
    const allowed = d && ((s.role === "pro" && d.pro_id === s.uid) || (d.client_role === s.role && d.client_id === s.uid) || (s.role === "admin" && (await can("pros", "view"))));
    if (!d || !allowed) return new NextResponse("Not found", { status: 404 });
    stored = d.stored_path; name = d.original_name; mime = d.mime;
  } else if (kind === "kyc") {
    const k = await one<{ pro_id: number; stored_path: string | null; original_name: string | null; mime: string | null }>("SELECT pro_id, stored_path, original_name, mime FROM sky_pro_kyc WHERE id = ?", [Number(id)]);
    const allowed = k && ((s.role === "pro" && k.pro_id === s.uid) || (s.role === "admin" && (await can("pros", "edit"))));
    if (!k || !k.stored_path || !allowed) return new NextResponse("Not found", { status: 404 });
    stored = k.stored_path; name = k.original_name ?? "paper"; mime = k.mime ?? mime;
    if (s.role === "admin") await audit({ action: "pro.kyc_view", module: "pros", targetType: "pro", targetId: k.pro_id, detail: `Opened KYC paper #${id}` });
  } else return new NextResponse("Not found", { status: 404 });
  const buf = await readPrivate(stored);
  if (!buf) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": mime, "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
