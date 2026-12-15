import "server-only";
import { one, query } from "@/lib/db";
import type { CaseRow } from "./types";
import { activeStaffSql } from "@/features/admin/staff/legacy";

const COLS = `c.id, c.code, c.type_id, t.code AS type_code, t.name AS type_name, t.category, c.client_role, c.client_id,
  COALESCE(eb.business_name, eb.name, TRIM(CONCAT(cl.firstname,' ',cl.lastname))) AS client_name, c.title, c.status, c.priority, c.assignee_kind, c.assignee_id,
  CASE c.assignee_kind WHEN 'staff' THEN (SELECT TRIM(CONCAT(u.firstname,' ',u.lastname)) FROM users u WHERE u.id = c.assignee_id)
                       WHEN 'pro' THEN (SELECT p.name FROM sky_pros p WHERE p.id = c.assignee_id) END AS assignee_name,
  c.assigned_at, c.due_at, c.fee, c.fee_status, c.registration_id, c.reference_no, c.renewal_due_at, c.esign_required, c.esign_status, c.created_at, c.updated_at, c.completed_at,
  (SELECT COUNT(*) FROM sky_doc_case_items i WHERE i.case_id = c.id AND i.kind = 'upload' AND i.status <> 'na') AS items_total,
  (SELECT COUNT(*) FROM sky_doc_case_items i WHERE i.case_id = c.id AND i.kind = 'upload' AND i.status IN ('accepted','uploaded')) AS items_done,
  (SELECT COUNT(*) FROM sky_doc_case_items i WHERE i.case_id = c.id AND i.required = 1 AND i.kind = 'upload' AND i.status IN ('pending','rejected')) AS items_pending`;
const FROM = `FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id
  LEFT JOIN eb_vendor_list eb ON c.client_role = 'entrepreneur' AND eb.id = c.client_id
  LEFT JOIN client_list cl ON c.client_role = 'customer' AND cl.id = c.client_id`;

export type CaseFilters = { q?: string; status?: string; type?: string; assignee?: string; priority?: string; view?: string };
function where(f: CaseFilters, me: number) {
  const w = ["1=1"];
  const p: unknown[] = [];
  const q = (f.q ?? "").trim();
  if (q) {
    const s = `%${q}%`;
    w.push("(c.code LIKE ? OR c.title LIKE ? OR eb.business_name LIKE ? OR eb.name LIKE ? OR TRIM(CONCAT(cl.firstname,' ',cl.lastname)) LIKE ? OR c.reference_no LIKE ?)");
    p.push(s, s, s, s, s, s);
  }
  if (f.status === "open") w.push("c.status NOT IN ('done','cancelled')");
  else if (f.status) (w.push("c.status = ?"), p.push(f.status));
  if (f.type) (w.push("t.code = ?"), p.push(f.type));
  if (f.priority && /^[123]$/.test(f.priority)) (w.push("c.priority = ?"), p.push(Number(f.priority)));
  if (f.assignee === "none") w.push("c.assignee_id IS NULL");
  else if (f.assignee === "me") (w.push("c.assignee_kind = 'staff' AND c.assignee_id = ?"), p.push(me));
  else if (f.assignee === "pro") w.push("c.assignee_kind = 'pro'");
  else if (f.assignee && /^\d+$/.test(f.assignee)) (w.push("c.assignee_kind = 'staff' AND c.assignee_id = ?"), p.push(Number(f.assignee)));
  if (f.view === "overdue") w.push("c.status IN ('review','filing') AND c.due_at < NOW()");
  if (f.view === "waiting") w.push("c.status IN ('new','collecting')");
  return { sql: w.join(" AND "), p };
}

export async function listCases(f: CaseFilters, me: number, page = 1, size = 30) {
  const { sql, p } = where(f, me);
  const [rows, tot] = await Promise.all([
    query<CaseRow>(`SELECT ${COLS} ${FROM} WHERE ${sql} ORDER BY (c.status IN ('done','cancelled')), c.priority DESC, c.due_at IS NULL, c.due_at, c.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]),
    one<{ n: number }>(`SELECT COUNT(*) AS n ${FROM} WHERE ${sql}`, p),
  ]);
  return { rows, total: tot?.n ?? 0 };
}
export async function exportCases(f: CaseFilters, me: number) {
  const { sql, p } = where(f, me);
  return query<CaseRow>(`SELECT ${COLS} ${FROM} WHERE ${sql} ORDER BY c.id DESC LIMIT 5000`, p);
}

export async function caseCounts() {
  const rows = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM sky_doc_cases GROUP BY status");
  const m: Record<string, number> = {};
  for (const r of rows) m[r.status] = Number(r.n);
  const x = await one<{ overdue: number; unassigned: number; renew: number }>(
    `SELECT SUM(status IN ('review','filing') AND due_at < NOW()) AS overdue, SUM(assignee_id IS NULL AND status NOT IN ('done','cancelled')) AS unassigned,
            SUM(status = 'done' AND renewal_due_at IS NOT NULL AND renewal_due_at <= CURDATE() + INTERVAL 45 DAY) AS renew FROM sky_doc_cases`,
  );
  return { byStatus: m, overdue: Number(x?.overdue ?? 0), unassigned: Number(x?.unassigned ?? 0), renew: Number(x?.renew ?? 0) };
}

export const listStaff = () => query<{ id: number; name: string }>(`SELECT id, TRIM(CONCAT(firstname, ' ', lastname)) AS name FROM users WHERE ${activeStaffSql("")} ORDER BY firstname, id`);
export const listPros = () => query<{ id: number; name: string }>("SELECT id, name FROM sky_pros ORDER BY name LIMIT 300").catch(() => []);

/* ── Types, checklist, templates ───────────────────────────────────────────────────────────── */
export type DocType = { id: number; code: string; name: string; category: string; description: string | null; fee: number; sla_days: number; renewal_months: number | null; recurrence: string; remind_days_before: number; registration_code: string | null; is_active: number; sort_order: number; items: number; cases: number };
export const listTypes = () =>
  query<DocType>(
    `SELECT t.*, (SELECT COUNT(*) FROM sky_doc_checklist k WHERE k.type_id = t.id) AS items, (SELECT COUNT(*) FROM sky_doc_cases c WHERE c.type_id = t.id) AS cases FROM sky_doc_types t ORDER BY t.sort_order, t.id`,
  );
export type CheckItem = { id: number; type_id: number; item_key: string; label: string; help: string | null; required: number; kind: "upload" | "info"; sort_order: number };
export const listChecklist = (typeId: number) => query<CheckItem>("SELECT * FROM sky_doc_checklist WHERE type_id = ? ORDER BY sort_order, id", [typeId]);
export type Template = { id: number; slug: string; title: string; category: string; description: string | null; type_id: number | null; type_name: string | null; body: string | null; is_active: number; sort_order: number; updated_at: string };
export const listTemplates = () => query<Template>("SELECT m.*, t.name AS type_name FROM sky_doc_templates m LEFT JOIN sky_doc_types t ON t.id = m.type_id ORDER BY m.sort_order, m.id");

/* ── Reminders ─────────────────────────────────────────────────────────────────────────────── */
export type ReminderRow = { id: number; case_id: number | null; case_code: string | null; client_role: string; client_id: number; client_name: string | null; kind: string; remind_at: string; message: string; sent_at: string | null };
export const listReminders = (scope: "pending" | "sent") =>
  query<ReminderRow>(
    `SELECT r.id, r.case_id, c.code AS case_code, r.client_role, r.client_id, COALESCE(eb.business_name, eb.name, TRIM(CONCAT(cl.firstname,' ',cl.lastname))) AS client_name, r.kind, r.remind_at, r.message, r.sent_at
     FROM sky_doc_reminders r LEFT JOIN sky_doc_cases c ON c.id = r.case_id
     LEFT JOIN eb_vendor_list eb ON r.client_role = 'entrepreneur' AND eb.id = r.client_id LEFT JOIN client_list cl ON r.client_role = 'customer' AND cl.id = r.client_id
     WHERE ${scope === "pending" ? "r.sent_at IS NULL" : "r.sent_at IS NOT NULL"} ORDER BY r.remind_at ${scope === "pending" ? "" : "DESC"} LIMIT 100`,
  );
export type RenewalRow = { id: number; code: string; title: string; client_name: string | null; client_id: number; client_role: string; renewal_due_at: string; type_name: string; days: number };
export const listRenewals = () =>
  query<RenewalRow>(
    `SELECT c.id, c.code, c.title, COALESCE(eb.business_name, eb.name, TRIM(CONCAT(cl.firstname,' ',cl.lastname))) AS client_name, c.client_id, c.client_role, c.renewal_due_at, t.name AS type_name, DATEDIFF(c.renewal_due_at, CURDATE()) AS days
     ${FROM} WHERE c.status = 'done' AND c.renewal_due_at IS NOT NULL ORDER BY c.renewal_due_at LIMIT 100`,
  );

/* ── One case ──────────────────────────────────────────────────────────────────────────────── */
export type ItemRow = { id: number; label: string; help: string | null; required: number; kind: "upload" | "info"; status: string; note: string | null; sort_order: number };
export type FileRow = { id: number; item_id: number | null; version: number; original_name: string; mime: string; size_bytes: number; uploader_kind: string; deliverable: number; note: string | null; is_current: number; created_at: string };
export type NoteRow = { id: number; author_kind: string; author_name: string | null; body: string; client_visible: number; created_at: string };
export type EventRow = { id: number; kind: string; actor_kind: string | null; detail: string | null; created_at: string };

export const getCase = (id: number) => one<CaseRow>(`SELECT ${COLS} ${FROM} WHERE c.id = ?`, [id]);
export const getCaseByCode = (code: string) => one<CaseRow>(`SELECT ${COLS} ${FROM} WHERE c.code = ?`, [code]);

export async function caseDetail(id: number, staffView: boolean) {
  const [items, files, notes, events, reminders] = await Promise.all([
    query<ItemRow>("SELECT id, label, help, required, kind, status, note, sort_order FROM sky_doc_case_items WHERE case_id = ? ORDER BY sort_order, id", [id]),
    query<FileRow>(`SELECT id, item_id, version, original_name, mime, size_bytes, uploader_kind, deliverable, note, is_current, created_at FROM sky_doc_files WHERE case_id = ? ${staffView ? "" : "AND is_current = 1"} ORDER BY created_at DESC, id DESC`, [id]),
    query<NoteRow>(
      `SELECT n.id, n.author_kind, CASE n.author_kind WHEN 'staff' THEN (SELECT TRIM(CONCAT(u.firstname,' ',u.lastname)) FROM users u WHERE u.id = n.author_id) WHEN 'pro' THEN (SELECT p.name FROM sky_pros p WHERE p.id = n.author_id) END AS author_name,
         n.body, n.client_visible, n.created_at FROM sky_doc_notes n WHERE n.case_id = ? ${staffView ? "" : "AND n.client_visible = 1"} ORDER BY n.id DESC LIMIT 100`,
      [id],
    ),
    staffView ? query<EventRow>("SELECT id, kind, actor_kind, detail, created_at FROM sky_doc_events WHERE case_id = ? ORDER BY id DESC LIMIT 100", [id]) : Promise.resolve([] as EventRow[]),
    staffView ? query<{ id: number; kind: string; remind_at: string; message: string; sent_at: string | null }>("SELECT id, kind, remind_at, message, sent_at FROM sky_doc_reminders WHERE case_id = ? ORDER BY remind_at DESC", [id]) : Promise.resolve([]),
  ]);
  return { items, files, notes, events, reminders };
}

/** Client side: only their own cases (role + id come from the session, never from the request). */
export const clientCases = (role: string, id: number) => query<CaseRow>(`SELECT ${COLS} ${FROM} WHERE c.client_role = ? AND c.client_id = ? ORDER BY (c.status IN ('done','cancelled')), c.id DESC LIMIT 100`, [role, id]);
export const clientCase = (role: string, id: number, code: string) => one<CaseRow>(`SELECT ${COLS} ${FROM} WHERE c.code = ? AND c.client_role = ? AND c.client_id = ?`, [code, role, id]);
export const clientStartable = (id: number) =>
  query<{ code: string; name: string; description: string | null; fee: number; sla_days: number; category: string }>(
    `SELECT t.code, t.name, t.description, t.fee, t.sla_days, t.category FROM sky_doc_types t WHERE t.is_active = 1 AND t.registration_code IS NULL
       AND NOT EXISTS (SELECT 1 FROM sky_doc_cases c WHERE c.type_id = t.id AND c.client_role = 'entrepreneur' AND c.client_id = ? AND c.status NOT IN ('done','cancelled')) ORDER BY t.sort_order, t.id`,
    [id],
  );

export type FileAccess = { id: number; case_id: number; stored_path: string; original_name: string; mime: string; client_role: string; client_id: number; assignee_kind: string | null; assignee_id: number | null; is_current: number; deliverable: number };
export const fileForAccess = (id: number) =>
  one<FileAccess>(
    `SELECT f.id, f.case_id, f.stored_path, f.original_name, f.mime, f.is_current, f.deliverable, c.client_role, c.client_id, c.assignee_kind, c.assignee_id FROM sky_doc_files f JOIN sky_doc_cases c ON c.id = f.case_id WHERE f.id = ?`,
    [id],
  );

/* ── Reports ───────────────────────────────────────────────────────────────────────────────── */
export async function docReports(days = 90) {
  const [turn, backlog, byType, byAssignee, weekly] = await Promise.all([
    one<{ avg_days: number | null; done: number; within: number }>(
      `SELECT AVG(TIMESTAMPDIFF(HOUR, c.created_at, c.completed_at)) / 24 AS avg_days, COUNT(*) AS done, SUM(c.completed_at <= COALESCE(c.due_at, c.completed_at)) AS within
       FROM sky_doc_cases c WHERE c.status = 'done' AND c.completed_at >= NOW() - INTERVAL ? DAY`, [days]),
    query<{ status: string; n: number; avg_age: number }>("SELECT status, COUNT(*) AS n, AVG(DATEDIFF(NOW(), created_at)) AS avg_age FROM sky_doc_cases WHERE status NOT IN ('done','cancelled') GROUP BY status"),
    query<{ name: string; opened: number; done: number; avg_days: number | null }>(
      `SELECT t.name, COUNT(*) AS opened, SUM(c.status = 'done') AS done, AVG(CASE WHEN c.status = 'done' THEN TIMESTAMPDIFF(HOUR, c.created_at, c.completed_at) / 24 END) AS avg_days
       FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.created_at >= NOW() - INTERVAL ? DAY GROUP BY t.id, t.name ORDER BY opened DESC LIMIT 20`, [days]),
    query<{ name: string; open_n: number; done_n: number }>(
      `SELECT COALESCE(CASE c.assignee_kind WHEN 'staff' THEN (SELECT TRIM(CONCAT(u.firstname,' ',u.lastname)) FROM users u WHERE u.id = c.assignee_id) WHEN 'pro' THEN (SELECT CONCAT(p.name, ' (pro)') FROM sky_pros p WHERE p.id = c.assignee_id) END, 'Unassigned') AS name,
         SUM(c.status NOT IN ('done','cancelled')) AS open_n, SUM(c.status = 'done' AND c.completed_at >= NOW() - INTERVAL ? DAY) AS done_n FROM sky_doc_cases c GROUP BY c.assignee_kind, c.assignee_id ORDER BY open_n DESC LIMIT 20`, [days]),
    query<{ wk: string; opened: number; done: number }>(
      `SELECT DATE_FORMAT(d, '%d %b') AS wk, opened, done FROM (
         SELECT DATE(DATE_SUB(c.created_at, INTERVAL WEEKDAY(c.created_at) DAY)) AS d, COUNT(*) AS opened, SUM(c.status = 'done') AS done FROM sky_doc_cases c WHERE c.created_at >= NOW() - INTERVAL 12 WEEK GROUP BY d) x ORDER BY d`),
  ]);
  return { turn, backlog, byType, byAssignee, weekly };
}
