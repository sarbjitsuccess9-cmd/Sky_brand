import "server-only";
import { one, query } from "@/lib/db";
import type { RuleRow } from "./catalog";
import type { EndpointRow } from "./webhooks";
import type { JobRow } from "./jobs";

// Admin reads for /admin/automation. Lists take {q, status, page} and return {rows,total}; CSV export reuses the same filters.
export const PAGE = 25;
const like = (q?: string) => `%${(q ?? "").trim().replace(/[%_\\]/g, "\\$&")}%`;

export type EventRow = { id: number; type: string; payload: string | null; actor_role: string | null; actor_id: number | null; status: string; attempts: number; matched: number; error: string | null; created_at: string; processed_at: string | null };
export async function listEvents(f: { q?: string; status?: string; type?: string; page?: number; all?: boolean }) {
  const where: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(type LIKE ? OR payload LIKE ?)"); p.push(like(f.q), like(f.q)); }
  if (f.status) { where.push("status = ?"); p.push(f.status); }
  if (f.type) { where.push("type LIKE ?"); p.push(`${f.type.replace(/[%_\\]/g, "")}%`); }
  const w = where.join(" AND ");
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_auto_events WHERE ${w}`, p))?.n ?? 0);
  const rows = await query<EventRow>(`SELECT * FROM sky_auto_events WHERE ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, [...p, f.all ? 5000 : PAGE, f.all ? 0 : ((f.page ?? 1) - 1) * PAGE]);
  return { rows, total };
}

export type RuleListRow = RuleRow & { runs_24h: number; errors_24h: number };
export async function listRules(f: { q?: string; state?: string }) {
  const where: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(r.name LIKE ? OR r.event_pattern LIKE ? OR r.description LIKE ?)"); p.push(like(f.q), like(f.q), like(f.q)); }
  if (f.state === "on") where.push("r.enabled = 1");
  if (f.state === "off") where.push("r.enabled = 0");
  return query<RuleListRow>(
    `SELECT r.*, (SELECT COUNT(*) FROM sky_automation_runs x WHERE x.rule_id = r.id AND x.status IN ('ok','error') AND x.created_at > NOW() - INTERVAL 1 DAY) AS runs_24h,
            (SELECT COUNT(*) FROM sky_automation_runs x WHERE x.rule_id = r.id AND x.status = 'error' AND x.created_at > NOW() - INTERVAL 1 DAY) AS errors_24h
     FROM sky_automation_rules r WHERE ${where.join(" AND ")} ORDER BY r.enabled DESC, r.priority, r.id`, p);
}
export const getRule = (id: number) => one<RuleRow>("SELECT * FROM sky_automation_rules WHERE id = ?", [id]);

export type RunRow = { id: number; rule_id: number; rule_name: string | null; event_id: number | null; event_type: string | null; status: string; result: string | null; error: string | null; once_value: string | null; duration_ms: number; created_at: string };
export async function listRuns(f: { q?: string; status?: string; rule?: number; page?: number; all?: boolean }) {
  const where: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(r.name LIKE ? OR x.event_type LIKE ? OR x.result LIKE ?)"); p.push(like(f.q), like(f.q), like(f.q)); }
  if (f.status) { where.push("x.status = ?"); p.push(f.status); }
  if (f.rule) { where.push("x.rule_id = ?"); p.push(f.rule); }
  const w = where.join(" AND ");
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_automation_runs x LEFT JOIN sky_automation_rules r ON r.id = x.rule_id WHERE ${w}`, p))?.n ?? 0);
  const rows = await query<RunRow>(`SELECT x.*, r.name AS rule_name FROM sky_automation_runs x LEFT JOIN sky_automation_rules r ON r.id = x.rule_id WHERE ${w} ORDER BY x.id DESC LIMIT ? OFFSET ?`, [...p, f.all ? 5000 : PAGE, f.all ? 0 : ((f.page ?? 1) - 1) * PAGE]);
  return { rows, total };
}

export const listEndpoints = () => query<EndpointRow & { sent: number; failed: number }>(
  "SELECT e.*, (SELECT COUNT(*) FROM sky_webhook_deliveries d WHERE d.endpoint_id = e.id AND d.status = 'ok') AS sent, (SELECT COUNT(*) FROM sky_webhook_deliveries d WHERE d.endpoint_id = e.id AND d.status IN ('failed','dead')) AS failed FROM sky_webhook_endpoints e ORDER BY e.id");

export type DeliveryRow = { id: number; endpoint_id: number; endpoint_name: string | null; event_type: string; status: string; attempts: number; next_attempt_at: string | null; response_code: number | null; response_snippet: string | null; error: string | null; duration_ms: number | null; is_test: number; created_at: string; body: string };
export async function listDeliveries(f: { q?: string; status?: string; endpoint?: number; page?: number; all?: boolean }) {
  const where: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(d.event_type LIKE ? OR e.name LIKE ? OR d.error LIKE ?)"); p.push(like(f.q), like(f.q), like(f.q)); }
  if (f.status) { where.push("d.status = ?"); p.push(f.status); }
  if (f.endpoint) { where.push("d.endpoint_id = ?"); p.push(f.endpoint); }
  const w = where.join(" AND ");
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_webhook_deliveries d LEFT JOIN sky_webhook_endpoints e ON e.id = d.endpoint_id WHERE ${w}`, p))?.n ?? 0);
  const rows = await query<DeliveryRow>(`SELECT d.*, e.name AS endpoint_name FROM sky_webhook_deliveries d LEFT JOIN sky_webhook_endpoints e ON e.id = d.endpoint_id WHERE ${w} ORDER BY d.id DESC LIMIT ? OFFSET ?`, [...p, f.all ? 5000 : PAGE, f.all ? 0 : ((f.page ?? 1) - 1) * PAGE]);
  return { rows, total };
}

export type CallRow = { id: number; purpose: string; provider: string; model: string | null; prompt_key: string | null; prompt_version: number | null; tokens_in: number; tokens_out: number; cost_inr: number; latency_ms: number; ok: number; error: string | null; redactions: number; ref_type: string | null; ref_id: number | null; created_at: string };
export async function listAiCalls(f: { q?: string; status?: string; page?: number; all?: boolean }) {
  const where: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q) { where.push("(purpose LIKE ? OR provider LIKE ? OR error LIKE ?)"); p.push(like(f.q), like(f.q), like(f.q)); }
  if (f.status === "ok") where.push("ok = 1");
  if (f.status === "failed") where.push("ok = 0");
  const w = where.join(" AND ");
  const total = Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_ai_calls WHERE ${w}`, p))?.n ?? 0);
  const rows = await query<CallRow>(`SELECT * FROM sky_ai_calls WHERE ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, [...p, f.all ? 5000 : PAGE, f.all ? 0 : ((f.page ?? 1) - 1) * PAGE]);
  return { rows, total };
}

export const listJobs = () => query<JobRow>("SELECT * FROM sky_jobs ORDER BY enabled DESC, job_key");
export const recentJobRuns = (limit = 15) => query<{ id: number; job_key: string; status: string; result: string | null; error: string | null; duration_ms: number; started_at: string }>("SELECT * FROM sky_job_runs ORDER BY id DESC LIMIT ?", [limit]);

export type TaskRow = { id: number; title: string; body: string | null; link: string | null; priority: string; status: string; assigned_staff: number | null; staff_name: string | null; due_at: string | null; created_at: string };
export async function listTasks(f: { status?: string; q?: string }) {
  const where = ["1=1"];
  const p: unknown[] = [];
  if (f.status) { where.push("t.status = ?"); p.push(f.status); }
  if (f.q) { where.push("(t.title LIKE ? OR t.body LIKE ?)"); p.push(like(f.q), like(f.q)); }
  return query<TaskRow>(`SELECT t.*, TRIM(CONCAT(u.firstname,' ',COALESCE(u.lastname,''))) AS staff_name FROM sky_automation_tasks t LEFT JOIN users u ON u.id = t.assigned_staff WHERE ${where.join(" AND ")} ORDER BY t.status = 'open' DESC, FIELD(t.priority,'high','normal','low'), t.id DESC LIMIT 200`, p);
}
export const recentTags = () => query<{ entity_type: string; entity_id: number; tag: string; created_at: string; rule_name: string | null }>("SELECT g.entity_type, g.entity_id, g.tag, g.created_at, r.name AS rule_name FROM sky_automation_tags g LEFT JOIN sky_automation_rules r ON r.id = g.rule_id ORDER BY g.id DESC LIMIT 40");

export async function overview() {
  const n = async (sql: string) => Number((await one<{ n: number }>(sql).catch(() => null))?.n ?? 0);
  const [events24, runs24, errors24, pendingEvents, failedHooks, openTasks, rulesOn, rulesAll, deadHooks, jobsFailed, drafts] = await Promise.all([
    n("SELECT COUNT(*) AS n FROM sky_auto_events WHERE created_at > NOW() - INTERVAL 1 DAY"),
    n("SELECT COUNT(*) AS n FROM sky_automation_runs WHERE status IN ('ok','error') AND created_at > NOW() - INTERVAL 1 DAY"),
    n("SELECT COUNT(*) AS n FROM sky_automation_runs WHERE status = 'error' AND created_at > NOW() - INTERVAL 1 DAY"),
    n("SELECT COUNT(*) AS n FROM sky_auto_events WHERE status IN ('pending','failed')"),
    n("SELECT COUNT(*) AS n FROM sky_webhook_deliveries WHERE status = 'failed'"),
    n("SELECT COUNT(*) AS n FROM sky_automation_tasks WHERE status = 'open'"),
    n("SELECT COUNT(*) AS n FROM sky_automation_rules WHERE enabled = 1"),
    n("SELECT COUNT(*) AS n FROM sky_automation_rules"),
    n("SELECT COUNT(*) AS n FROM sky_webhook_deliveries WHERE status = 'dead'"),
    n("SELECT COUNT(*) AS n FROM sky_jobs WHERE last_status = 'error'"),
    n("SELECT COUNT(*) AS n FROM sky_ai_drafts WHERE status = 'new'"),
  ]);
  return { events24, runs24, errors24, pendingEvents, failedHooks, deadHooks, openTasks, rulesOn, rulesAll, jobsFailed, drafts };
}
