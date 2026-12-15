import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { exportCoupons, exportRedemptions } from "@/features/coupons/admin/queries";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

// CSV of coupons (all, or one bulk batch with ?batch=) or of redemptions (?what=redemptions). Needs coupons → export; audited.
export async function GET(req: NextRequest) {
  await requirePermission("coupons", "export");
  const sp = req.nextUrl.searchParams;
  let csv: string;
  let name: string;
  if (sp.get("what") === "redemptions") {
    const rows = await exportRedemptions();
    const head = ["id", "code", "campaign", "variant", "user_role", "user_id", "scope", "ref", "base_amount", "discount", "extra_days", "upgrade_plan", "payment_id", "order_id", "owner_role", "owner_id", "commission", "applied_at"];
    csv = [head.join(",")].concat(rows.map((r) => head.map((h) => cell(r[h])).join(","))).join("\n");
    name = "coupon-redemptions";
    await audit({ action: "coupon.export", module: "coupons", detail: `Exported ${rows.length} redemptions` });
  } else {
    const batch = Number(sp.get("batch")) || undefined;
    const rows = await exportCoupons(batch);
    const head = ["code", "title", "kind", "value", "max_discount", "min_amount", "scopes", "plan_ids", "user_types", "states", "usage_limit", "per_user_limit", "used_count", "applied", "starts_at", "expires_at", "stackable", "auto_apply", "claim_required", "campaign", "variant", "status"];
    csv = [head.join(",")].concat(rows.map((r) => head.map((h) => cell((r as unknown as Record<string, unknown>)[h])).join(","))).join("\n");
    name = batch ? `coupons-batch-${batch}` : "coupons";
    await audit({ action: "coupon.export", module: "coupons", detail: `Exported ${rows.length} coupons${batch ? ` (batch ${batch})` : ""}` });
  }
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
