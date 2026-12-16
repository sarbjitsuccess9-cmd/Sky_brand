import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { adminTours } from "@/features/tutorials/queries";

// CSV of the tutorials list (same filters as the page) with the usage numbers.
export const dynamic = "force-dynamic";
const cell = (v: unknown) => {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // spreadsheet formula guard
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  await requirePermission("tutorials", "export");
  const sp = new URL(req.url).searchParams;
  const rows = await adminTours({ q: sp.get("q") ?? undefined, panel: sp.get("panel") ?? undefined, status: sp.get("status") ?? undefined });
  const head = ["id", "slug", "title", "kind", "panel", "route", "audience", "status", "steps", "views", "starts", "completed", "skipped", "helpful_yes", "helpful_no", "updated_at"];
  const lines = [head.join(","), ...rows.map((t) => [t.id, t.slug, t.title, t.kind, t.panel, t.route, t.audience, t.status, t.steps, t.views, t.starts, t.completes, t.skips, t.helpful, t.unhelpful, t.updated_at].map(cell).join(","))];
  await audit({ action: "tutorial.export", module: "tutorials", detail: `${rows.length} rows` });
  return new Response(`﻿${lines.join("\n")}\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="tutorials-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
