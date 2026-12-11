import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { csAudit } from "@/features/users360/audit";
import { buildExport, toCsv } from "@/features/users360/export";
import { parseRole, ROLE_DEFS } from "@/features/users360/roles";

export const dynamic = "force-dynamic";

// GET /admin/users/[role]/[id]/export?format=json|csv — everything we hold about one account. Needs "export" on Users and on the account type.
export async function GET(req: NextRequest, ctx: { params: Promise<{ role: string; id: string }> }) {
  const { role: r, id: rawId } = await ctx.params;
  const role = parseRole(r);
  const id = Number.parseInt(rawId, 10);
  if (!role || !Number.isFinite(id)) return new NextResponse("Not found", { status: 404 });
  await requirePermission("users360", "export");
  await requirePermission(ROLE_DEFS[role].module, "export");
  const format = req.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  const data = await buildExport(role, id);
  if (!data) return new NextResponse("Not found", { status: 404 });
  await csAudit({ action: "export", role, id, field: format, reason: "Full data export" });
  const name = `sky-${role}-${id}-${new Date().toISOString().slice(0, 10)}.${format}`;
  const body = format === "csv" ? toCsv(data) : JSON.stringify(data, null, 2);
  return new NextResponse(body, { headers: { "content-type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
}
