import "server-only";
import { query } from "@/lib/db";
import { activeStaffSql } from "@/features/admin/staff/legacy";

// Admin → Support: requests, staff roles, contact options, reports. Reads only; writes are in ./actions.ts.
export type StaffUser = { id: number; name: string };
export const staffUsers = () => query<StaffUser>(`SELECT id, TRIM(CONCAT_WS(' ', firstname, lastname)) AS name FROM users WHERE ${activeStaffSql("")} ORDER BY firstname, id`);

export type AdminRequest = {
  id: number; option_key: string | null; label: string | null; kind: string; topic: string; role_key: string; requester_role: string | null; requester_id: number | null;
  name: string; phone: string | null; email: string | null; mode: string; city: string | null; preferred_at: string | null; details: string | null;
  status: "requested" | "assigned" | "in_progress" | "done" | "cancelled"; assigned_staff: number | null; staff_name: string | null; overloaded: number;
  due_at: string | null; created_at: string; closed_at: string | null; resolution: string | null; breached: number;
};
export async function listRequests(f: { status?: string; role?: string; mine?: number }): Promise<AdminRequest[]> {
  const w: string[] = [];
  const p: unknown[] = [];
  if (f.status === "open") w.push("r.status IN ('requested','assigned','in_progress')");
  else if (f.status === "unassigned") w.push("r.status = 'requested' AND r.assigned_staff IS NULL");
  else if (f.status === "breached") w.push("((r.status IN ('requested','assigned','in_progress') AND r.due_at < NOW()) OR (r.closed_at IS NOT NULL AND r.closed_at > r.due_at))");
  else if (["done", "cancelled"].includes(f.status ?? "")) (w.push("r.status = ?"), p.push(f.status));
  if (f.role) (w.push("r.role_key = ?"), p.push(f.role));
  if (f.mine) (w.push("r.assigned_staff = ?"), p.push(f.mine));
  return query<AdminRequest>(
    `SELECT r.id, r.option_key, o.label, r.kind, r.topic, r.role_key, r.requester_role, r.requester_id, r.name, r.phone, r.email, r.mode, r.city, r.preferred_at, r.details,
            r.status, r.assigned_staff, (SELECT TRIM(CONCAT_WS(' ', firstname, lastname)) FROM users u WHERE u.id = r.assigned_staff) AS staff_name, r.overloaded,
            r.due_at, r.created_at, r.closed_at, r.resolution,
            ((r.status IN ('requested','assigned','in_progress') AND r.due_at < NOW()) OR (r.closed_at IS NOT NULL AND r.closed_at > r.due_at)) AS breached
     FROM sky_requests r LEFT JOIN sky_contact_options o ON o.option_key = r.option_key
     ${w.length ? `WHERE ${w.join(" AND ")}` : ""}
     ORDER BY r.status IN ('done','cancelled'), r.due_at IS NULL, r.due_at LIMIT 200`,
    p,
  );
}
export const requestEvents = (id: number) =>
  query<{ kind: string; detail: string | null; created_at: string; staff: string | null }>(
    "SELECT e.kind, e.detail, e.created_at, (SELECT firstname FROM users u WHERE u.id = e.staff_id) AS staff FROM sky_request_events e WHERE e.request_id = ? ORDER BY e.id",
    [id],
  );
export const requestCounts = async () => {
  const [r] = await query<{ open: number; unassigned: number; breached: number }>(
    `SELECT SUM(status IN ('requested','assigned','in_progress')) AS \`open\`, SUM(status = 'requested' AND assigned_staff IS NULL) AS unassigned,
            SUM((status IN ('requested','assigned','in_progress') AND due_at < NOW()) OR (closed_at IS NOT NULL AND closed_at > due_at)) AS breached FROM sky_requests`,
  );
  return { open: Number(r?.open ?? 0), unassigned: Number(r?.unassigned ?? 0), breached: Number(r?.breached ?? 0) };
};

export type RoleRow = { role_key: string; label: string; description: string | null; sort_order: number; is_active: number };
export type AssignmentRow = {
  id: number; staff_id: number; staff_name: string | null; role_key: string; is_active: number; max_open: number; languages: string | null; states: string | null; cities: string | null;
  online_ok: number; hours_start: number | null; hours_end: number | null; days: string; open_count: number;
};
export const listRoles = () => query<RoleRow>("SELECT * FROM sky_staff_roles ORDER BY sort_order, role_key");
export const listAssignments = () =>
  query<AssignmentRow>(
    `SELECT a.*, (SELECT TRIM(CONCAT_WS(' ', firstname, lastname)) FROM users u WHERE u.id = a.staff_id) AS staff_name,
            (SELECT COUNT(*) FROM sky_requests x WHERE x.assigned_staff = a.staff_id AND x.role_key = a.role_key AND x.status IN ('assigned','in_progress')) AS open_count
     FROM staff_role_assignments a ORDER BY a.role_key, a.staff_id`,
  );

export type OptionRow = {
  option_key: string; label: string; blurb: string | null; kind: string; topic: string; roles: string; audience: string; min_plan: string | null; hours_start: number | null; hours_end: number | null;
  days: string; sla_minutes: number; icon: string | null; contact_value: string | null; fields: string | null; sort_order: number; is_active: number;
};
export const listAllOptions = () => query<OptionRow>("SELECT * FROM sky_contact_options ORDER BY sort_order, option_key");

export type RoleReport = { role_key: string; label: string; open: number; unassigned: number; done30: number; cancelled30: number; avg_min: number | null; breaches: number; staff: number };
export const roleReports = () =>
  query<RoleReport>(
    `SELECT s.role_key, s.label,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.role_key = s.role_key AND r.status IN ('requested','assigned','in_progress')) AS \`open\`,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.role_key = s.role_key AND r.status = 'requested' AND r.assigned_staff IS NULL) AS unassigned,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.role_key = s.role_key AND r.status = 'done' AND r.closed_at >= NOW() - INTERVAL 30 DAY) AS done30,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.role_key = s.role_key AND r.status = 'cancelled' AND r.closed_at >= NOW() - INTERVAL 30 DAY) AS cancelled30,
            (SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE, r.created_at, r.closed_at))) FROM sky_requests r WHERE r.role_key = s.role_key AND r.status = 'done' AND r.closed_at >= NOW() - INTERVAL 30 DAY) AS avg_min,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.role_key = s.role_key AND ((r.status IN ('requested','assigned','in_progress') AND r.due_at < NOW()) OR (r.closed_at IS NOT NULL AND r.closed_at > r.due_at AND r.closed_at >= NOW() - INTERVAL 30 DAY))) AS breaches,
            (SELECT COUNT(*) FROM staff_role_assignments a WHERE a.role_key = s.role_key AND a.is_active = 1) AS staff
     FROM sky_staff_roles s WHERE s.is_active = 1 ORDER BY s.sort_order`,
  );
export type StaffReport = { staff_id: number; name: string | null; open: number; done30: number; avg_min: number | null; chats30: number };
export const staffReports = () =>
  query<StaffReport>(
    `SELECT a.staff_id, (SELECT TRIM(CONCAT_WS(' ', firstname, lastname)) FROM users u WHERE u.id = a.staff_id) AS name,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.assigned_staff = a.staff_id AND r.status IN ('assigned','in_progress')) AS \`open\`,
            (SELECT COUNT(*) FROM sky_requests r WHERE r.assigned_staff = a.staff_id AND r.status = 'done' AND r.closed_at >= NOW() - INTERVAL 30 DAY) AS done30,
            (SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE, r.created_at, r.closed_at))) FROM sky_requests r WHERE r.assigned_staff = a.staff_id AND r.status = 'done' AND r.closed_at >= NOW() - INTERVAL 30 DAY) AS avg_min,
            (SELECT COUNT(*) FROM sky_chat_threads t WHERE t.assigned_admin = a.staff_id AND t.assigned_at >= NOW() - INTERVAL 30 DAY) AS chats30
     FROM (SELECT DISTINCT staff_id FROM staff_role_assignments WHERE is_active = 1) a ORDER BY done30 DESC`,
  );
