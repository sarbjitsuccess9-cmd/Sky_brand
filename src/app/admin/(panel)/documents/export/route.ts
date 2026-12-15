import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { exportCases } from "@/features/docmgmt/queries";
import { STATUS_LABEL } from "@/features/docmgmt/types";

export const dynamic = "force-dynamic";
const esc = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula guard
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  const s = await requirePermission("documents", "export");
  const u = new URL(req.url).searchParams;
  const rows = await exportCases({ q: u.get("q") ?? undefined, status: u.get("status") ?? undefined, type: u.get("type") ?? undefined, assignee: u.get("assignee") ?? undefined, priority: u.get("priority") ?? undefined, view: u.get("view") ?? undefined }, s.uid);
  const head = ["Case", "Type", "Client", "Client ID", "Status", "Priority", "Assigned to", "Due", "Fee", "Fee status", "Reference no.", "Renewal due", "Papers needed", "Opened", "Completed"];
  const lines = [head.join(",")].concat(
    rows.map((r) => [r.code, r.type_name, r.client_name, `${r.client_role}:${r.client_id}`, STATUS_LABEL[r.status] ?? r.status, r.priority, r.assignee_name, r.due_at, r.fee, r.fee_status, r.reference_no, r.renewal_due_at, r.items_pending, r.created_at, r.completed_at].map(esc).join(",")),
  );
  await audit({ action: "doc_case.export", module: "documents", targetType: "doc_case", targetId: null, detail: `Exported ${rows.length} case(s)` });
  return new Response("﻿" + lines.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="documentation-cases-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
}
