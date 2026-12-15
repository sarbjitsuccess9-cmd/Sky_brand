import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { leaderboard, periodOf } from "@/features/staffv2/scoring";

/** Monthly performance report as CSV. */
export async function GET(req: NextRequest) {
  await requirePermission("scoring", "export");
  const p = req.nextUrl.searchParams.get("period") ?? "";
  const period = /^\d{4}-\d{2}$/.test(p) ? p : periodOf();
  const rows = await leaderboard(period);
  const esc = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const head = ["rank", "name", "position", "type", "office", "score", "own_score", "team_score", "at_risk"];
  const csv = [head.join(","), ...rows.map((r, i) => [i + 1, esc(r.name), esc(r.position), esc(r.type_name), esc(r.office), r.score ?? "", r.own_score ?? "", r.team_score ?? "", r.at_risk ? "yes" : "no"].join(","))].join("\n");
  await audit({ action: "scoring.export", module: "scoring", detail: `${period}: ${rows.length} people` });
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="staff-performance-${period}.csv"` } });
}
