import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { listVendors } from "@/features/chains/queries";
import { toCsv } from "@/features/pros/csv";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await requirePermission("sellers", "export");
  const sp = req.nextUrl.searchParams;
  const { rows } = await listVendors({ q: sp.get("q") ?? undefined, status: sp.get("status") ?? undefined, all: true });
  await audit({ action: "b2b.export", module: "sellers", detail: `${rows.length} rows` });
  return new NextResponse(toCsv(["id", "code", "shop", "owner", "email", "mobile", "plan", "products", "status", "joined"], rows.map((v) => [v.id, v.code, v.shop_name, v.shop_owner, v.email, v.contact, v.plans, v.products, v.status ? "active" : "paused", v.date_created])),
    { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="b2b-sellers-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
