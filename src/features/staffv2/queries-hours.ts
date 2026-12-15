import "server-only";
import { query } from "@/lib/db";
import { fmtMin } from "./time";

export type Scope = "default" | "role" | "position" | "type" | "staff";
export async function weeklyText(scope: Scope, id: number): Promise<string[]> {
  const rows = await query<{ weekday: number; start_min: number; end_min: number }>("SELECT weekday, start_min, end_min FROM sky_staff_hours WHERE scope = ? AND scope_id = ? ORDER BY weekday, start_min", [scope, id]);
  return Array.from({ length: 7 }, (_, d) => rows.filter((r) => r.weekday === d).map((r) => `${fmtMin(r.start_min)}-${fmtMin(r.end_min)}`).join(", "));
}
export const scopesInUse = () => query<{ scope: string; scope_id: number; n: number }>("SELECT scope, scope_id, COUNT(*) AS n FROM sky_staff_hours GROUP BY scope, scope_id ORDER BY FIELD(scope,'default','role','position','type','staff'), scope_id");
export const listHolidays = () => query<{ id: number; d: string; name: string; office_id: number }>("SELECT id, DATE_FORMAT(holiday_date,'%Y-%m-%d') AS d, name, office_id FROM sky_holidays WHERE holiday_date >= CURDATE() - INTERVAL 30 DAY ORDER BY holiday_date");
export const listPasses = () => query<{ id: number; name: string; until_at: string; reason: string | null; by_name: string | null }>(
  `SELECT p.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, p.until_at, p.reason, (SELECT TRIM(CONCAT(g.firstname,' ',g.lastname)) FROM users g WHERE g.id = p.granted_by) AS by_name
   FROM sky_staff_hour_passes p JOIN users u ON u.id = p.user_id WHERE p.revoked_at IS NULL AND p.until_at > NOW() ORDER BY p.until_at`);
export const listIpRules = () => query<{ id: number; scope: string; scope_id: number; pattern: string; note: string | null }>("SELECT id, scope, scope_id, pattern, note FROM sky_staff_ip_rules ORDER BY FIELD(scope,'default','role','position','type','staff'), scope_id, id");
export const listShifts = () => query<{ id: number; name: string; d: string; start_min: number; end_min: number; note: string | null }>(
  `SELECT s.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, DATE_FORMAT(s.shift_date,'%Y-%m-%d') AS d, s.start_min, s.end_min, s.note FROM sky_staff_shifts s JOIN users u ON u.id = s.user_id WHERE s.shift_date >= CURDATE() - INTERVAL 3 DAY ORDER BY s.shift_date, s.start_min LIMIT 200`);
export const listLeaveAll = () => query<{ id: number; name: string; kind: string; f: string; t: string; status: string; reason: string | null }>(
  `SELECT l.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, l.kind, DATE_FORMAT(l.from_date,'%Y-%m-%d') AS f, DATE_FORMAT(l.to_date,'%Y-%m-%d') AS t, l.status, l.reason FROM sky_staff_leave l JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 60`);
