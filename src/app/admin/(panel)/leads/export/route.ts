import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { toCsv } from "@/features/keywords/csv";
import { exportLeads } from "@/features/leads/queries";
import { FILTER_KEYS, type LeadFilters } from "@/features/leads/types";

export const dynamic = "force-dynamic";

// CSV of the leads matching the list filters (staff with leads → export).
export async function GET(req: NextRequest) {
  const s = await requirePermission("leads", "export");
  const sp = req.nextUrl.searchParams;
  const f: LeadFilters = {};
  for (const k of FILTER_KEYS) {
    const v = sp.get(k);
    if (v) f[k] = v;
  }
  const rows = await exportLeads(f, s.uid);
  const head = ["id", "created", "name", "email", "phone", "company", "city", "state", "source", "interest", "stage", "score", "priority", "owner", "value_estimate", "won_value", "tags", "first_response", "next_followup", "repeat_of", "message"];
  const body = rows.map((l) => [l.id, l.created_at, l.name, l.email, l.phone, l.company, l.city, l.state, l.source_key, l.interest, l.stage_key, l.score, l.priority, l.owner_name?.trim(), l.value_estimate, l.won_value, l.tags, l.first_response_at, l.next_followup_at, l.dup_of, l.message]);
  await audit({ action: "lead.export", module: "leads", detail: `${rows.length} rows` });
  return new NextResponse(toCsv(head, body), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
