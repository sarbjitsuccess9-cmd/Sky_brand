import "server-only";
import { one, query } from "@/lib/db";
import { ADMIN_MODULES } from "../modules";
import { staffRowSql } from "../staff/legacy";

export type RoleRow = { id: number; role_key: string; name: string; description: string | null; is_system: number; is_all: number; members: number; modules: number };
export async function listRoles(): Promise<RoleRow[]> {
  return query<RoleRow>(
    `SELECT r.id, r.role_key, r.name, r.description, r.is_system, r.is_all,
            (SELECT COUNT(*) FROM sky_staff_profiles p WHERE p.role_id = r.id) AS members,
            (SELECT COUNT(*) FROM sky_admin_role_perms x WHERE x.role_id = r.id AND x.can_view = 1) AS modules
     FROM sky_admin_roles r ORDER BY r.is_all DESC, r.is_system DESC, r.name`,
  );
}

export type RolePermRow = { module: string; can_view: number; can_edit: number; can_delete: number; can_export: number };
export async function getRole(id: number) {
  const role = await one<RoleRow>(
    `SELECT r.id, r.role_key, r.name, r.description, r.is_system, r.is_all, (SELECT COUNT(*) FROM sky_staff_profiles p WHERE p.role_id = r.id) AS members, 0 AS modules
     FROM sky_admin_roles r WHERE r.id = ?`,
    [id],
  );
  if (!role) return null;
  const perms = await query<RolePermRow>("SELECT module, can_view, can_edit, can_delete, can_export FROM sky_admin_role_perms WHERE role_id = ?", [id]);
  const staff = await query<{ user_id: number; name: string; email: string }>(
    `SELECT p.user_id, CONCAT(u.firstname, ' ', u.lastname) AS name, u.email FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id WHERE p.role_id = ? ORDER BY name`,
    [id],
  );
  return { role, perms, staff };
}

export type StaffRow = {
  user_id: number; name: string; email: string; mobile: string | null; job_title: string | null; role_id: number | null; role_name: string | null; is_all: number | null;
  is_owner: number; status: "active" | "suspended" | "invited"; must_reset: number; last_login_at: string | null; last_login_ip: string | null; created_at: string; overrides: number;
};
export type StaffFilters = { q?: string; status?: string; role?: number };
export async function listStaff(f: StaffFilters): Promise<StaffRow[]> {
  const w = [staffRowSql("u")];
  const p: unknown[] = [];
  if (f.q) {
    w.push("(u.firstname LIKE ? OR u.lastname LIKE ? OR CONCAT(u.firstname,' ',u.lastname) LIKE ? OR u.email LIKE ? OR s.mobile LIKE ? OR CAST(u.id AS CHAR) = ?)");
    const like = `%${f.q}%`;
    p.push(like, like, like, like, like, f.q);
  }
  if (f.status === "active" || f.status === "suspended" || f.status === "invited") { w.push("COALESCE(s.status,'active') = ?"); p.push(f.status); }
  if (f.role) { w.push("s.role_id = ?"); p.push(f.role); }
  return query<StaffRow>(
    `SELECT u.id AS user_id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, s.mobile, s.job_title, s.role_id, r.name AS role_name, r.is_all,
            COALESCE(s.is_owner, 1) AS is_owner, COALESCE(s.status,'active') AS status, COALESCE(s.must_reset,0) AS must_reset,
            COALESCE(s.last_login_at, u.last_login) AS last_login_at, s.last_login_ip, u.date_added AS created_at,
            (SELECT COUNT(*) FROM sky_staff_overrides o WHERE o.user_id = u.id) AS overrides
     FROM users u LEFT JOIN sky_staff_profiles s ON s.user_id = u.id LEFT JOIN sky_admin_roles r ON r.id = s.role_id
     WHERE ${w.join(" AND ")} ORDER BY COALESCE(s.is_owner,1) DESC, u.firstname, u.id`,
    p,
  );
}

export type StaffDetail = StaffRow & { notes: string | null; suspended_reason: string | null; suspended_at: string | null; invite_expires_at: string | null; invited_by: number | null; created_by: number | null; has_profile: number; password_changed_at: string | null };
export async function getStaff(uid: number): Promise<{ staff: StaffDetail; overrides: { module: string; can_view: number | null; can_edit: number | null; can_delete: number | null; can_export: number | null }[] } | null> {
  const staff = await one<StaffDetail>(
    `SELECT u.id AS user_id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, s.mobile, s.job_title, s.role_id, r.name AS role_name, r.is_all,
            COALESCE(s.is_owner, 1) AS is_owner, COALESCE(s.status,'active') AS status, COALESCE(s.must_reset,0) AS must_reset,
            COALESCE(s.last_login_at, u.last_login) AS last_login_at, s.last_login_ip, u.date_added AS created_at, 0 AS overrides,
            s.notes, s.suspended_reason, s.suspended_at, s.invite_expires_at, s.invited_by, s.created_by, s.user_id IS NOT NULL AS has_profile, s.password_changed_at
     FROM users u LEFT JOIN sky_staff_profiles s ON s.user_id = u.id LEFT JOIN sky_admin_roles r ON r.id = s.role_id
     WHERE u.id = ? AND ${staffRowSql("u")}`,
    [uid],
  );
  if (!staff) return null;
  const overrides = await query<{ module: string; can_view: number | null; can_edit: number | null; can_delete: number | null; can_export: number | null }>(
    "SELECT module, can_view, can_edit, can_delete, can_export FROM sky_staff_overrides WHERE user_id = ?",
    [uid],
  );
  return { staff, overrides };
}

export type LoginRow = { id: number; login: string; success: number; reason: string | null; ip: string | null; user_agent: string | null; created_at: string };
export async function staffLogins(uid: number, limit = 40): Promise<LoginRow[]> {
  return query<LoginRow>("SELECT id, login, success, reason, ip, user_agent, created_at FROM sky_staff_logins WHERE user_id = ? ORDER BY id DESC LIMIT ?", [uid, limit]);
}

export async function staffStats(uid: number) {
  const r = await one<{ actions: number; last_action: string | null; fails: number; logins: number }>(
    `SELECT (SELECT COUNT(*) FROM sky_audit_log WHERE staff_id = ?) AS actions,
            (SELECT MAX(created_at) FROM sky_audit_log WHERE staff_id = ?) AS last_action,
            (SELECT COUNT(*) FROM sky_staff_logins WHERE user_id = ? AND success = 0 AND created_at >= NOW() - INTERVAL 7 DAY) AS fails,
            (SELECT COUNT(*) FROM sky_staff_logins WHERE user_id = ? AND success = 1) AS logins`,
    [uid, uid, uid, uid],
  );
  return r ?? { actions: 0, last_action: null, fails: 0, logins: 0 };
}

export async function listStaffOptions(): Promise<{ id: number; name: string }[]> {
  return query<{ id: number; name: string }>(`SELECT id, TRIM(CONCAT(firstname,' ',lastname)) AS name FROM users WHERE ${staffRowSql("")} ORDER BY firstname, id`);
}

export const MODULE_KEYS = ADMIN_MODULES.map((m) => m.key);
