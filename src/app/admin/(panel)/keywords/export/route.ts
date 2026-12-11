import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { query } from "@/lib/db";
import { toCsv } from "@/features/keywords/csv";
import { exportKeywords } from "@/features/keywords/queries";

export const dynamic = "force-dynamic";

// CSV exports of the keyword module (staff with keywords → export). kind = keywords | targets | ranks | search.
export async function GET(req: NextRequest) {
  await requirePermission("keywords", "export");
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind") ?? "keywords";
  let head: string[] = [];
  let rows: unknown[][] = [];
  if (kind === "targets") {
    head = ["keyword", "page_type", "page_path", "page_title", "primary"];
    rows = (await query<{ term: string; target_type: string; target_path: string; target_title: string | null; is_primary: number }>(
      "SELECT k.term, t.target_type, t.target_path, t.target_title, t.is_primary FROM sky_keyword_targets t JOIN sky_keywords k ON k.id = t.keyword_id ORDER BY k.term, t.id LIMIT 50000",
    )).map((r) => [r.term, r.target_type, r.target_path, r.target_title, r.is_primary ? "yes" : "no"]);
  } else if (kind === "ranks") {
    head = ["keyword", "date", "position", "engine", "url", "source"];
    rows = (await query<{ term: string; tracked_on: string; position: number; engine: string; url: string | null; source: string }>(
      "SELECT k.term, r.tracked_on, r.position, r.engine, r.url, r.source FROM sky_keyword_ranks r JOIN sky_keywords k ON k.id = r.keyword_id ORDER BY k.term, r.tracked_on LIMIT 100000",
    )).map((r) => [r.term, String(r.tracked_on).slice(0, 10), r.position || "", r.engine, r.url, r.source]);
  } else if (kind === "search") {
    head = ["search", "times", "found_nothing", "last_searched"];
    rows = (await query<{ q: string; n: number; z: number; last_at: string }>(
      "SELECT q, COUNT(*) AS n, SUM(results = 0) AS z, MAX(created_at) AS last_at FROM sky_search_log WHERE created_at >= NOW() - INTERVAL 90 DAY GROUP BY q ORDER BY n DESC LIMIT 20000",
    )).map((r) => [r.q, r.n, r.z, String(r.last_at).slice(0, 19)]);
  } else {
    head = ["keyword", "language", "intent", "status", "priority", "monthly_volume", "difficulty", "cluster", "owner", "pages_mapped", "latest_position", "latest_checked", "notes"];
    rows = (await exportKeywords({ q: sp.get("q") ?? undefined, status: sp.get("status") ?? undefined, intent: sp.get("intent") ?? undefined, cluster: sp.get("cluster") ?? undefined, mapped: sp.get("mapped") ?? undefined })).map((k) => [
      k.term, k.language, k.intent, k.status, k.priority, k.monthly_volume, k.difficulty, k.cluster_name, k.owner_name, k.targets, k.last_pos === null ? "" : k.last_pos || "100+", k.last_tracked ? String(k.last_tracked).slice(0, 10) : "", k.notes,
    ]);
  }
  await audit({ action: "keyword.export", module: "keywords", detail: `${kind}: ${rows.length} rows` });
  return new NextResponse(toCsv(head, rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="keywords-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
