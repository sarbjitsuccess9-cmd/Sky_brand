import "server-only";
import { query } from "@/lib/db";

export type ChangeRow = { id: number; staff_id: number; action: string; to_position_id: number | null; reason: string; requested_by: number; status: string; decided_by: number | null; decided_at: string | null; decision_note: string | null; created_at: string; staff_name: string; by_name: string; to_position: string | null };
export const listChanges = (status?: string) =>
  query<ChangeRow>(
    `SELECT c.*, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS staff_name, TRIM(CONCAT(r.firstname,' ',r.lastname)) AS by_name, p.name AS to_position
     FROM sky_staff_changes c JOIN users u ON u.id = c.staff_id JOIN users r ON r.id = c.requested_by LEFT JOIN sky_positions p ON p.id = c.to_position_id
     ${status ? "WHERE c.status = ?" : ""} ORDER BY c.id DESC LIMIT 100`, status ? [status] : [],
  ).catch(() => []);

export type WarningRow = { id: number; staff_id: number; kind: string; reason: string; plan: string | null; due_date: string | null; status: string; source: string; outcome: string | null; created_at: string; staff_name: string; by_name: string | null };
export const listWarnings = (open: boolean) =>
  query<WarningRow>(
    `SELECT w.*, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS staff_name, (SELECT TRIM(CONCAT(r.firstname,' ',r.lastname)) FROM users r WHERE r.id = w.raised_by) AS by_name
     FROM sky_staff_warnings w JOIN users u ON u.id = w.staff_id WHERE ${open ? "w.status = 'open'" : "w.status <> 'open'"} ORDER BY w.id DESC LIMIT 100`,
  ).catch(() => []);

export const listOffices = () => query<{ id: number; name: string; code: string; company_id: number; city: string | null }>("SELECT id, name, code, company_id, city FROM sky_offices WHERE is_active = 1 ORDER BY is_hq DESC, name").catch(() => []);
export const listRolesLite = () => query<{ id: number; name: string }>("SELECT id, name FROM sky_admin_roles ORDER BY is_all DESC, name").catch(() => []);
export const contactRoles = () => query<{ role_key: string; label: string }>("SELECT role_key, label FROM sky_staff_roles WHERE is_active = 1 ORDER BY sort_order, label").catch(() => []);
