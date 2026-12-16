import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { toCsv } from "@/features/keywords/csv";
import { adminBriefs, exportRequests } from "@/features/ventures/admin-queries";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await requirePermission("ventures", "export");
  const kind = new URL(req.url).searchParams.get("kind") === "briefs" ? "briefs" : "requests";
  let csv: string;
  if (kind === "briefs") {
    const { rows } = await adminBriefs({}, 1, 5000);
    csv = toCsv(["Code", "Business", "Sector", "Contact", "Phone", "Email", "City", "Score", "Tier", "Team", "Status", "Specialist", "Created"], rows.map((b) => [b.code, b.business_name, b.sector, b.contact_name, b.phone, b.email, b.city, b.score, b.tier, b.team_label, b.status, b.assignee_name, b.created_at]));
  } else {
    const rows = await exportRequests();
    csv = toCsv(["Code", "Name", "Phone", "Email", "City", "Ideas", "Budget", "Timeline", "Status", "Pipeline", "Specialist", "Created", "Decided"], rows.map((r) => [r.code, r.name, r.phone, r.email, r.city, r.ventures, r.budget_band, r.timeline, r.status, r.pipeline, r.assignee_name, r.created_at, r.decided_at]));
  }
  await audit({ action: "ventures.export", module: "ventures", targetType: kind, targetId: 0, detail: `Exported ${kind}` });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ventures-${kind}.csv"` } });
}
