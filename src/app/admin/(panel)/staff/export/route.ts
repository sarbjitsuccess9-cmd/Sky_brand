import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { listStaff } from "@/features/admin/staff/queries";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export async function GET(req: NextRequest) {
  await requirePermission("staff", "export");
  const sp = req.nextUrl.searchParams;
  const rows = await listStaff({ q: sp.get("q") ?? undefined, status: sp.get("status") ?? undefined, role: Number(sp.get("role")) || undefined });
  const csv = [["id", "name", "email", "mobile", "role", "status", "last_login"].join(",")]
    .concat(rows.map((r) => [r.user_id, r.name, r.email, r.mobile, r.is_owner ? "Owner" : r.role_name, r.status, r.last_login_at].map(cell).join(",")))
    .join("\n");
  await audit({ action: "staff.export", module: "staff", detail: `Exported ${rows.length} staff rows` });
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="staff-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
