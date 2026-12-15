import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { toCsv } from "@/features/keywords/csv";
import { exportLeads, exportLog } from "@/features/leadgen/admin/queries";

export const dynamic = "force-dynamic";

// Admin-only CSV (contains full lead contact details) — needs the export permission and is audited.
export async function GET(req: NextRequest) {
  await requirePermission("leads", "export");
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind") === "log" ? "log" : "leads";
  const stamp = new Date().toISOString().slice(0, 10);
  let csv: string;
  let n: number;
  if (kind === "log") {
    const rows = await exportLog({ batch: Number(sp.get("batch")) || undefined, event: sp.get("event") ?? undefined, q: sp.get("q") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
    n = rows.length;
    csv = toCsv(["time", "batch", "lead", "member_type", "member_id", "member", "event", "detail", "staff"], rows.map((r) => [r.created_at, r.batch_title, r.lead_code, r.member_role, r.member_id, r.member_name, r.event, r.detail, r.staff_name]));
  } else {
    const batch = Number(sp.get("batch")) || undefined;
    const rows = await exportLeads(batch);
    n = rows.length;
    csv = toCsv(["batch_code", "batch", "lead_code", "created", "status", "name", "phone", "email", "city", "state", "category", "need", "budget", "offers", "claims", "claimed_by", "won"], rows.map((l) => [l.batch_code, l.batch_title, l.code, l.created_at, l.status, l.full_name, l.phone, l.email, l.city, l.state, l.category, l.need_text, l.budget, l.offers, l.claims_count, l.claimed_by, l.converted]));
  }
  await audit({ action: "leadgen.export", module: "leads", detail: `${kind}: ${n} rows` });
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="lead-batches-${kind}-${stamp}.csv"` } });
}
