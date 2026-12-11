import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { listAiCalls, listDeliveries, listEvents, listRuns } from "@/features/automation/queries";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const csv = (head: string[], rows: unknown[][]) => [head.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n");

// CSV of the Events / Run history / Webhook deliveries / AI calls lists (same filters as the page, up to 5,000 rows). Needs automation → export.
export async function GET(req: NextRequest) {
  await requirePermission("automation", "export");
  const sp = req.nextUrl.searchParams;
  const what = sp.get("what") ?? "events";
  const f = { q: sp.get("q") || undefined, status: sp.get("status") || undefined, all: true };
  let body = "";
  if (what === "events") {
    const { rows } = await listEvents(f);
    body = csv(["id", "type", "status", "rules_matched", "actor", "created_at", "error", "payload"], rows.map((e) => [e.id, e.type, e.status, e.matched, e.actor_role ? `${e.actor_role}:${e.actor_id}` : "", e.created_at, e.error, e.payload]));
  } else if (what === "runs") {
    const { rows } = await listRuns(f);
    body = csv(["id", "rule", "event_type", "event_id", "status", "duration_ms", "created_at", "error"], rows.map((r) => [r.id, r.rule_name, r.event_type, r.event_id, r.status, r.duration_ms, r.created_at, r.error]));
  } else if (what === "deliveries") {
    const { rows } = await listDeliveries(f);
    body = csv(["id", "endpoint", "event_type", "status", "attempts", "response_code", "error", "created_at"], rows.map((d) => [d.id, d.endpoint_name, d.event_type, d.status, d.attempts, d.response_code, d.error, d.created_at]));
  } else if (what === "ai") {
    const { rows } = await listAiCalls(f);
    body = csv(["id", "purpose", "provider", "model", "prompt", "tokens_in", "tokens_out", "cost_inr", "latency_ms", "ok", "error", "created_at"], rows.map((c) => [c.id, c.purpose, c.provider, c.model, c.prompt_key ? `${c.prompt_key} v${c.prompt_version}` : "", c.tokens_in, c.tokens_out, c.cost_inr, c.latency_ms, c.ok, c.error, c.created_at]));
  } else return NextResponse.json({ error: "unknown export" }, { status: 400 });
  await audit({ action: "automation.export", module: "automation", detail: `Exported ${what}` });
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="automation-${what}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
