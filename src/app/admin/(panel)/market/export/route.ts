import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { exportTicks } from "@/features/market/queries";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

// CSV of hourly market ticks: /admin/market/export?series=index|all|<series>&days=30
export async function GET(req: NextRequest) {
  await requirePermission("market", "export");
  const sp = req.nextUrl.searchParams;
  const series = (sp.get("series") || "index").slice(0, 80);
  const days = Math.min(365, Math.max(1, Number(sp.get("days")) || 30));
  const rows = await exportTicks(series, days);
  const head = ["series", "label", "kind", "hour", "index_value", "raw_level", "orders", "gmv_inr", "signups", "searches", "visits", "illustrative"];
  const csv = [head.join(",")].concat(rows.map((r) => [r.series, r.label, r.kind, r.t, Number(r.value).toFixed(3), Number(r.activity).toFixed(3), r.orders, Number(r.gmv).toFixed(2), r.signups, r.searches, r.visits, r.is_seed ? "yes" : "no"].map(cell).join(","))).join("\n");
  await audit({ action: "market.export", module: "market", detail: `Exported ${rows.length} ticks (${series}, ${days} days)` });
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="sky-market-${series.replace(/[^a-z0-9]+/gi, "-")}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
