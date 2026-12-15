import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { listFranchises } from "@/features/chains/queries";
import { toCsv } from "@/features/pros/csv";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await requirePermission("network", "export");
  const sp = req.nextUrl.searchParams;
  const { rows } = await listFranchises({ q: sp.get("q") ?? undefined, status: sp.get("status") ?? undefined, type: sp.get("type") ?? undefined, state: sp.get("state") ?? undefined, all: true });
  await audit({ action: "franchise.export", module: "network", detail: `${rows.length} rows` });
  const csv = toCsv(
    ["id", "code", "name", "franchise", "type", "territory", "city", "state", "status", "royalty_pct", "monthly_target", "credit_limit", "outstanding", "agreement_until", "mobile", "email", "joined"],
    rows.map((f) => [f.id, f.franchisee_code, f.name, f.franchise_name, f.franchise_type, f.franchise_territory, f.outlet_city, f.outlet_state, f.approval_status, f.royalty_percentage, f.minimum_monthly_target, f.credit_limit, f.outstanding_balance, f.agreement_valid_until, f.mobile, f.email, f.registration_date]));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="franchise-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
