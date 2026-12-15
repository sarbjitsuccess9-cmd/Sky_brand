import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { adminListPros, adminPayouts, adminLedger } from "@/features/pros/adminQueries";
import { toCsv } from "@/features/pros/csv";

export const dynamic = "force-dynamic";

// CSV exports (pros → export). kind = pros | payouts | ledger. Contact columns are included because staff may see them; KYC numbers never are.
export async function GET(req: NextRequest) {
  await requirePermission("pros", "export");
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind") ?? "pros";
  let head: string[]; let rows: unknown[][];
  if (kind === "payouts") {
    head = ["id", "professional", "amount", "status", "reference", "requested", "wallet_balance"];
    rows = (await adminPayouts("all")).map((p) => [p.id, p.pro_name, p.amount, p.status, p.reference, p.requested_at, p.balance]);
  } else if (kind === "ledger") {
    head = ["id", "when", "professional", "kind", "amount", "note"];
    rows = (await adminLedger(undefined, 5000)).map((l) => [l.id, l.created_at, l.pro_name, l.kind, l.amount, l.note]);
  } else {
    head = ["partner_id", "name", "firm", "type", "status", "email", "mobile", "city", "state", "registration_no", "plan", "plan_ends", "rating", "reviews", "open_cases", "total_cases", "won_cases", "joined"];
    const { rows: list } = await adminListPros({ q: sp.get("q") ?? undefined, type: sp.get("type") ?? undefined, status: sp.get("status") ?? undefined, all: true });
    rows = list.map((p) => [p.public_code, p.name, p.business_name, p.type_label, p.status, p.email, p.mobile, p.city, p.state, p.registration_no, p.plan_key, p.plan_ends_at, p.rating, p.rating_count, p.open_cases, p.total_cases, p.won_cases, p.created_at]);
  }
  await audit({ action: "pro.export", module: "pros", detail: `${kind}: ${rows.length} rows` });
  return new NextResponse(toCsv(head, rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pros-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
