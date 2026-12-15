import "server-only";
import { one, query } from "@/lib/db";
import { scoreOf, scoringRules } from "./core";
import type { LeadFilters, LeadRow, Source, Stage } from "./types";
import { activeStaffSql } from "@/features/admin/staff/legacy";

/* Reads for Admin → Leads. Every statement is parameterised; `where()` is the single place the filters become SQL. */

export const listStages = () => query<Stage>("SELECT stage_key, label, color, kind, sort_order, is_active FROM sky_lead_stages ORDER BY sort_order, stage_key");
export const listSources = () => query<Source>("SELECT source_key, label, sla_minutes, default_role_key, monthly_cost, is_active, sort_order FROM sky_lead_sources ORDER BY sort_order, source_key");
export const listStaff = () => query<{ id: number; name: string }>(`SELECT id, TRIM(CONCAT(firstname, ' ', lastname)) AS name FROM users WHERE ${activeStaffSql("")} ORDER BY firstname, id`);

const OPEN = "stage_key IN (SELECT stage_key FROM sky_lead_stages WHERE kind = 'open')";

function where(f: LeadFilters, me: number): { sql: string; p: unknown[] } {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  const q = (f.q ?? "").trim();
  if (q) {
    const s = `%${q}%`;
    w.push("(l.name LIKE ? OR l.email LIKE ? OR l.phone LIKE ? OR l.company LIKE ? OR l.message LIKE ? OR l.city LIKE ?)");
    p.push(s, s, s, s, s, s);
  }
  if (f.stage) (w.push("l.stage_key = ?"), p.push(f.stage));
  if (f.source) (w.push("l.source_key = ?"), p.push(f.source));
  if (f.owner === "none") w.push("l.owner_staff_id IS NULL");
  else if (f.owner === "me") (w.push("l.owner_staff_id = ?"), p.push(me));
  else if (f.owner && /^\d+$/.test(f.owner)) (w.push("l.owner_staff_id = ?"), p.push(Number(f.owner)));
  if (f.tag) (w.push("EXISTS (SELECT 1 FROM sky_lead_tags t WHERE t.lead_id = l.id AND t.tag = ?)"), p.push(f.tag));
  if (f.priority && /^[123]$/.test(f.priority)) (w.push("l.priority = ?"), p.push(Number(f.priority)));
  if (f.state) (w.push("l.state = ?"), p.push(f.state));
  if (f.overdue === "1")
    w.push(`(l.${OPEN} AND ((l.first_response_at IS NULL AND l.sla_due_at < NOW()) OR l.next_followup_at < NOW() OR EXISTS (SELECT 1 FROM sky_lead_tasks k WHERE k.lead_id = l.id AND k.done_at IS NULL AND k.due_at < NOW())))`);
  if (f.dup === "1") w.push("l.dup_of IS NOT NULL");
  if (f.min && /^\d+$/.test(f.min)) (w.push("l.score >= ?"), p.push(Number(f.min)));
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) (w.push("l.created_at >= ?"), p.push(`${f.from} 00:00:00`));
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) (w.push("l.created_at <= ?"), p.push(`${f.to} 23:59:59`));
  if (f.open === "1") w.push(`l.${OPEN}`);
  return { sql: w.join(" AND "), p };
}

const COLS = `l.id, l.source_key, l.source_ref, l.interest, l.name, l.email, l.phone, l.company, l.city, l.state, l.message, l.member_role, l.member_id, l.stage_key, l.score, l.priority,
  l.value_estimate, l.won_value, l.lost_reason, l.owner_staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS owner_name, l.assigned_at, l.first_response_at, l.sla_due_at, l.sla_breached_at,
  l.next_followup_at, l.last_activity_at, l.dup_of, l.enquiry_id, l.created_at, l.closed_at,
  (SELECT GROUP_CONCAT(t.tag ORDER BY t.tag SEPARATOR ',') FROM sky_lead_tags t WHERE t.lead_id = l.id) AS tags`;
const FROM = "FROM sky_leads l LEFT JOIN users u ON u.id = l.owner_staff_id";
const SORTS: Record<string, string> = {
  new: "l.created_at DESC, l.id DESC",
  score: "l.score DESC, l.created_at DESC",
  followup: "l.next_followup_at IS NULL, l.next_followup_at, l.created_at DESC",
  sla: "l.sla_due_at IS NULL, l.sla_due_at",
  activity: "l.last_activity_at DESC",
};

export async function listLeads(f: LeadFilters, o: { me: number; sort?: string; page?: number; pageSize?: number }): Promise<{ rows: LeadRow[]; total: number }> {
  const { sql, p } = where(f, o.me);
  const size = o.pageSize ?? 25;
  const page = Math.max(1, o.page ?? 1);
  const [rows, t] = await Promise.all([
    query<LeadRow>(`SELECT ${COLS} ${FROM} WHERE ${sql} ORDER BY ${SORTS[o.sort ?? "new"] ?? SORTS.new} LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]),
    one<{ n: number }>(`SELECT COUNT(*) AS n ${FROM} WHERE ${sql}`, p),
  ]);
  return { rows, total: Number(t?.n ?? 0) };
}

export async function exportLeads(f: LeadFilters, me: number): Promise<LeadRow[]> {
  const { sql, p } = where(f, me);
  return query<LeadRow>(`SELECT ${COLS} ${FROM} WHERE ${sql} ORDER BY l.id DESC LIMIT 50000`, p);
}

export async function boardData(f: LeadFilters, me: number, stages: Stage[]): Promise<{ cards: Record<string, LeadRow[]>; counts: Record<string, number> }> {
  const { sql, p } = where({ ...f, stage: undefined }, me);
  const counts: Record<string, number> = {};
  for (const r of await query<{ stage_key: string; n: number }>(`SELECT l.stage_key, COUNT(*) AS n ${FROM} WHERE ${sql} GROUP BY l.stage_key`, p)) counts[r.stage_key] = Number(r.n);
  const cards: Record<string, LeadRow[]> = {};
  await Promise.all(
    stages.map(async (s) => {
      cards[s.stage_key] = await query<LeadRow>(
        `SELECT ${COLS} ${FROM} WHERE ${sql} AND l.stage_key = ? ORDER BY ${s.kind === "open" ? "l.priority DESC, l.score DESC, l.created_at DESC" : "l.last_activity_at DESC"} LIMIT ${s.kind === "open" ? 40 : 15}`,
        [...p, s.stage_key],
      );
    }),
  );
  return { cards, counts };
}

export async function leadStats(me: number) {
  const r = await one<{ open_n: number; today: number; hot: number; late: number; tasks: number; mine: number; unowned: number }>(
    `SELECT
       (SELECT COUNT(*) FROM sky_leads WHERE ${OPEN}) AS open_n,
       (SELECT COUNT(*) FROM sky_leads WHERE created_at >= CURDATE()) AS today,
       (SELECT COUNT(*) FROM sky_leads WHERE ${OPEN} AND score >= 60) AS hot,
       (SELECT COUNT(*) FROM sky_leads WHERE ${OPEN} AND first_response_at IS NULL AND sla_due_at < NOW() AND dup_of IS NULL) AS late,
       (SELECT COUNT(*) FROM sky_lead_tasks WHERE done_at IS NULL AND due_at < NOW()) AS tasks,
       (SELECT COUNT(*) FROM sky_leads WHERE ${OPEN} AND owner_staff_id = ?) AS mine,
       (SELECT COUNT(*) FROM sky_leads WHERE ${OPEN} AND owner_staff_id IS NULL AND dup_of IS NULL) AS unowned`,
    [me],
  );
  return { open: Number(r?.open_n ?? 0), today: Number(r?.today ?? 0), hot: Number(r?.hot ?? 0), late: Number(r?.late ?? 0), tasks: Number(r?.tasks ?? 0), mine: Number(r?.mine ?? 0), unowned: Number(r?.unowned ?? 0) };
}

export async function filterOptions() {
  const [tags, states] = await Promise.all([
    query<{ tag: string; n: number }>("SELECT tag, COUNT(*) AS n FROM sky_lead_tags GROUP BY tag ORDER BY n DESC, tag LIMIT 60"),
    query<{ state: string }>("SELECT DISTINCT state FROM sky_leads WHERE state IS NOT NULL AND state <> '' ORDER BY state LIMIT 60"),
  ]);
  return { tags: tags.map((t) => t.tag), states: states.map((s) => s.state) };
}

/* ── One lead ─────────────────────────────────────────────────────────────────────────────── */
export type Activity = { id: number; kind: string; body: string; staff_id: number | null; staff_name: string | null; created_at: string };
export type Task = { id: number; title: string; due_at: string; staff_id: number | null; staff_name: string | null; done_at: string | null; created_at: string };

export async function getLead(id: number) {
  const lead = await one<LeadRow>(`SELECT ${COLS} ${FROM} WHERE l.id = ?`, [id]);
  if (!lead) return null;
  const [activities, tasks, dups, enquiry, rules] = await Promise.all([
    query<Activity>(`SELECT a.id, a.kind, a.body, a.staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS staff_name, a.created_at FROM sky_lead_activities a LEFT JOIN users u ON u.id = a.staff_id WHERE a.lead_id = ? ORDER BY a.id DESC LIMIT 200`, [id]),
    query<Task>(`SELECT t.id, t.title, t.due_at, t.staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS staff_name, t.done_at, t.created_at FROM sky_lead_tasks t LEFT JOIN users u ON u.id = t.staff_id WHERE t.lead_id = ? ORDER BY t.done_at IS NOT NULL, t.due_at`, [id]),
    query<{ id: number; name: string; stage_key: string; source_key: string; created_at: string }>(
      "SELECT id, name, stage_key, source_key, created_at FROM sky_leads WHERE id <> ? AND (dup_of = ? OR id = ? OR (? IS NOT NULL AND dup_of = ?)) ORDER BY id LIMIT 20",
      [id, id, lead.dup_of, lead.dup_of, lead.dup_of],
    ),
    lead.enquiry_id ? one<{ id: number; code: string; status: string }>("SELECT id, code, status FROM sky_enquiries WHERE id = ?", [lead.enquiry_id]) : Promise.resolve(null),
    scoringRules(),
  ]);
  const tagList = (lead.tags ?? "").split(",").filter(Boolean);
  const breakdown = scoreOf({ ...lead, value_estimate: lead.value_estimate }, tagList, rules);
  return { lead, activities, tasks, dups, enquiry, breakdown };
}

export async function leadViews(me: number) {
  return query<{ id: number; name: string; filters: string; is_shared: number; staff_id: number }>("SELECT id, name, filters, is_shared, staff_id FROM sky_lead_views WHERE staff_id = ? OR is_shared = 1 ORDER BY name", [me]);
}

export async function myTasks(me: number | null, scope: "mine" | "all") {
  return query<{ id: number; lead_id: number; lead_name: string; title: string; due_at: string; staff_name: string | null; overdue: number }>(
    `SELECT t.id, t.lead_id, l.name AS lead_name, t.title, t.due_at, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS staff_name, (t.due_at < NOW()) AS overdue
     FROM sky_lead_tasks t JOIN sky_leads l ON l.id = t.lead_id LEFT JOIN users u ON u.id = COALESCE(t.staff_id, l.owner_staff_id)
     WHERE t.done_at IS NULL ${scope === "mine" ? "AND COALESCE(t.staff_id, l.owner_staff_id) = ?" : "AND ? IS NOT NULL"} ORDER BY t.due_at LIMIT 200`,
    [me],
  );
}

/* ── Reports ──────────────────────────────────────────────────────────────────────────────── */
export async function leadReports(days: number) {
  const since = `NOW() - INTERVAL ${Math.max(1, Math.min(365, Math.round(days)))} DAY`;
  const [bySource, bySourceResp, daily, byStage, byStaff, stages] = await Promise.all([
    query<{ source_key: string; label: string; n: number; won: number; lost: number; open_n: number; won_value: number; cost: number; avg_score: number }>(
      `SELECT s.source_key, s.label, COUNT(l.id) AS n,
         SUM(st.kind = 'won') AS won, SUM(st.kind = 'lost') AS lost, SUM(st.kind = 'open') AS open_n,
         COALESCE(SUM(CASE WHEN st.kind = 'won' THEN COALESCE(l.won_value, l.value_estimate, 0) END), 0) AS won_value,
         s.monthly_cost AS cost, COALESCE(AVG(l.score), 0) AS avg_score
       FROM sky_lead_sources s
       LEFT JOIN sky_leads l ON l.source_key = s.source_key AND l.created_at >= ${since} AND l.dup_of IS NULL
       LEFT JOIN sky_lead_stages st ON st.stage_key = l.stage_key
       GROUP BY s.source_key, s.label, s.monthly_cost, s.sort_order HAVING n > 0 OR s.monthly_cost > 0 ORDER BY n DESC, s.sort_order`,
    ),
    query<{ source_key: string; mins: number }>(
      `SELECT source_key, AVG(TIMESTAMPDIFF(MINUTE, created_at, first_response_at)) AS mins FROM sky_leads WHERE first_response_at IS NOT NULL AND created_at >= ${since} GROUP BY source_key`,
    ),
    query<{ d: string; n: number; won: number }>(
      `SELECT DATE(l.created_at) AS d, COUNT(*) AS n, SUM(st.kind = 'won') AS won FROM sky_leads l JOIN sky_lead_stages st ON st.stage_key = l.stage_key WHERE l.created_at >= ${since} AND l.dup_of IS NULL GROUP BY DATE(l.created_at) ORDER BY d`,
    ),
    query<{ stage_key: string; n: number }>(`SELECT stage_key, COUNT(*) AS n FROM sky_leads WHERE created_at >= ${since} AND dup_of IS NULL GROUP BY stage_key`),
    query<{ staff_id: number; name: string; total: number; open_n: number; late: number; won: number; mins: number | null }>(
      `SELECT u.id AS staff_id, TRIM(CONCAT(u.firstname, ' ', u.lastname)) AS name, COUNT(l.id) AS total,
         SUM(st.kind = 'open') AS open_n, SUM(st.kind = 'open' AND l.first_response_at IS NULL AND l.sla_due_at < NOW()) AS late, SUM(st.kind = 'won') AS won,
         AVG(TIMESTAMPDIFF(MINUTE, l.created_at, l.first_response_at)) AS mins
       FROM sky_leads l JOIN users u ON u.id = l.owner_staff_id JOIN sky_lead_stages st ON st.stage_key = l.stage_key
       WHERE l.created_at >= ${since} GROUP BY u.id, u.firstname, u.lastname ORDER BY total DESC`,
    ),
    listStages(),
  ]);
  const resp = new Map(bySourceResp.map((r) => [r.source_key, Number(r.mins)]));
  return { bySource: bySource.map((s) => ({ ...s, n: Number(s.n), won: Number(s.won ?? 0), lost: Number(s.lost ?? 0), open_n: Number(s.open_n ?? 0), won_value: Number(s.won_value), cost: Number(s.cost), avg_score: Math.round(Number(s.avg_score)), mins: resp.get(s.source_key) ?? null })), daily, byStage, byStaff, stages };
}
