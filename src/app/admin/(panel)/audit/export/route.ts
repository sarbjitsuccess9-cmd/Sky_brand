import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit, exportAudit } from "@/features/admin/audit";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export async function GET(req: NextRequest) {
  await requirePermission("audit", "export");
  const sp = req.nextUrl.searchParams;
  const rows = await exportAudit({ staff: Number(sp.get("staff")) || undefined, module: sp.get("module") || undefined, action: sp.get("action") || undefined, q: sp.get("q") || undefined, from: sp.get("from") || undefined, to: sp.get("to") || undefined, target: sp.get("target") || undefined });
  const head = ["id", "when", "staff_id", "staff", "role", "action", "module", "target_type", "target_id", "detail", "ip"];
  const csv = [head.join(",")].concat(rows.map((r) => [r.id, r.created_at, r.staff_id, r.staff_name, r.role_name, r.action, r.module, r.target_type, r.target_id, r.detail, r.ip].map(cell).join(","))).join("\n");
  await audit({ action: "audit.export", module: "audit", detail: `Exported ${rows.length} audit rows` });
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
