import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { listEntrepreneurs, listRetailers } from "@/features/chains/queries";
import { toCsv } from "@/features/pros/csv";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await requirePermission("sellers", "export");
  const sp = req.nextUrl.searchParams;
  const f = { q: sp.get("q") ?? undefined, status: sp.get("status") ?? undefined, kind: sp.get("kind") ?? undefined, all: true };
  const ent = sp.get("tab") === "entrepreneurs";
  const date = new Date().toISOString().slice(0, 10);
  let csv: string;
  if (ent) {
    const { rows } = await listEntrepreneurs(f);
    await audit({ action: "entrepreneurs.export", module: "sellers", detail: `${rows.length} rows` });
    csv = toCsv(["id", "name", "business", "email", "mobile", "plan", "type", "products", "verified", "active", "joined"], rows.map((r) => [r.id, r.name, r.business_name, r.email, r.mobile, r.sky_plan, r.business_type, r.products, r.is_verified, r.is_active, r.registration_date]));
  } else {
    const { rows } = await listRetailers(f);
    await audit({ action: "retail.export", module: "sellers", detail: `${rows.length} rows` });
    csv = toCsv(["id", "name", "company", "email", "mobile", "type", "plan", "products", "verified", "active", "joined"], rows.map((r) => [r.id, r.name, r.company_name, r.email, r.mobile, r.business_type, r.subscription_type, r.products, r.is_verified, r.is_active, r.registration_date]));
  }
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${ent ? "entrepreneurs" : "retail-sellers"}-${date}.csv"` } });
}
