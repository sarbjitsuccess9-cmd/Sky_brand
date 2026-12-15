import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { toCsv } from "@/features/keywords/csv";
import { exportEnquiries } from "@/features/enquiries/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await requirePermission("leads", "export");
  const sp = req.nextUrl.searchParams;
  const rows = await exportEnquiries({ q: sp.get("q") ?? undefined, status: sp.get("status") ?? undefined, category: sp.get("category") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  const head = ["code", "created", "status", "category", "first_name", "full_name", "phone", "email", "city", "state", "budget", "urgency", "source", "offers", "picks", "assigned_to", "assigned_at", "need"];
  await audit({ action: "enquiry.export", module: "leads", detail: `${rows.length} rows` });
  return new NextResponse(toCsv(head, rows.map((e) => [e.code, e.created_at, e.status, e.category, e.first_name, e.full_name, e.phone, e.email, e.city, e.state, e.budget_band, e.urgency, e.source_key, e.offers, e.picks_count, e.assigned_name, e.assigned_at, e.need_text])), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="enquiries-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
