import "server-only";
import { exec, one, query } from "@/lib/db";
import { ACTIONS, ADMIN_MODULES, ADMIN_NAV, type Action } from "../modules";

// No-code roles: templates, panels, login types, per-person scopes. Data only; the permission engine stays in ../rbac.ts.
// Docs: docs/modules/opportunities.md (section "No-code roles")

export const MODULE_KEYS = ADMIN_MODULES.map((m) => m.key);

/** Where a role can land after sign-in: every sidebar page plus the main overview. */
export const LANDING_CHOICES = [{ href: "/admin", label: "Overview" }, ...ADMIN_NAV.filter((n) => n.href !== "/admin").map((n) => ({ href: n.href, label: n.label }))];
export const validLanding = (href: string | null | undefined): string | null => (href && LANDING_CHOICES.some((c) => c.href === href) ? href : null);

export type PermMap = Record<string, Action[]>;
/** "view,edit" strings (as stored in templates) → typed list, unknown modules dropped. */
export function parsePerms(json: string | null | undefined): PermMap {
  try {
    const raw = JSON.parse(json || "{}") as Record<string, string>;
    const out: PermMap = {};
    for (const [m, v] of Object.entries(raw)) {
      if (!MODULE_KEYS.includes(m)) continue;
      const acts = String(v).split(",").map((s) => s.trim()).filter((s): s is Action => (ACTIONS as string[]).includes(s));
      if (acts.length) out[m] = acts.includes("view") ? acts : ["view", ...acts];
    }
    return out;
  } catch {
    return {};
  }
}

export type Template = { id: number; tpl_key: string; name: string; description: string | null; icon: string; perms: PermMap; landing_route: string | null; scope_kind: "none" | "office" | "city" | "team"; is_system: number; sort_order: number };
type TemplateRow = Omit<Template, "perms"> & { perms: string };
export async function listTemplates(): Promise<Template[]> {
  const rows = await query<TemplateRow>("SELECT id, tpl_key, name, description, icon, perms, landing_route, scope_kind, is_system, sort_order FROM sky_role_templates ORDER BY sort_order, name").catch(() => []);
  return rows.map((r) => ({ ...r, perms: parsePerms(r.perms) }));
}
export async function getTemplate(id: number): Promise<Template | null> {
  const r = await one<TemplateRow>("SELECT id, tpl_key, name, description, icon, perms, landing_route, scope_kind, is_system, sort_order FROM sky_role_templates WHERE id = ?", [id]).catch(() => null);
  return r ? { ...r, perms: parsePerms(r.perms) } : null;
}

export type Panel = { id: number; panel_key: string; label: string; description: string | null; modules: string[]; home_route: string | null; is_active: number; roles: number };
export async function listPanels(): Promise<Panel[]> {
  const rows = await query<Omit<Panel, "modules"> & { modules: string }>(
    `SELECT p.id, p.panel_key, p.label, p.description, p.modules, p.home_route, p.is_active,
       (SELECT COUNT(*) FROM sky_role_meta m WHERE m.panel_id = p.id) AS roles FROM sky_panels p ORDER BY p.label`).catch(() => []);
  return rows.map((r) => ({ ...r, modules: safeList(r.modules), roles: Number(r.roles) }));
}
export const safeList = (json: string | null | undefined): string[] => {
  try { const v = JSON.parse(json || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && MODULE_KEYS.includes(x)) : []; } catch { return []; }
};

export type LoginType = { id: number; slug: string; label: string; tagline: string | null; landing_route: string; panel_id: number | null; is_active: number; role_ids: number[]; role_names: string[] };
export async function listLoginTypes(): Promise<LoginType[]> {
  const rows = await query<Omit<LoginType, "role_ids" | "role_names">>("SELECT id, slug, label, tagline, landing_route, panel_id, is_active FROM sky_login_types ORDER BY label").catch(() => []);
  if (!rows.length) return [];
  const links = await query<{ login_type_id: number; role_id: number; name: string }>("SELECT l.login_type_id, l.role_id, r.name FROM sky_login_type_roles l JOIN sky_admin_roles r ON r.id = l.role_id");
  return rows.map((r) => ({ ...r, role_ids: links.filter((l) => l.login_type_id === r.id).map((l) => l.role_id), role_names: links.filter((l) => l.login_type_id === r.id).map((l) => l.name) }));
}
export async function getLoginTypeBySlug(slug: string): Promise<LoginType | null> {
  const r = await one<Omit<LoginType, "role_ids" | "role_names">>("SELECT id, slug, label, tagline, landing_route, panel_id, is_active FROM sky_login_types WHERE slug = ?", [slug]).catch(() => null);
  if (!r) return null;
  const links = await query<{ role_id: number; name: string }>("SELECT l.role_id, r.name FROM sky_login_type_roles l JOIN sky_admin_roles r ON r.id = l.role_id WHERE l.login_type_id = ?", [r.id]);
  return { ...r, role_ids: links.map((l) => l.role_id), role_names: links.map((l) => l.name) };
}

export type RoleRow = { id: number; role_key: string; name: string; description: string | null; is_system: number; is_all: number; template_id: number | null; template_name: string | null; landing_route: string | null; scope_kind: string; panel_id: number | null; panel_label: string | null; members: number };
export async function rolesWithMeta(): Promise<RoleRow[]> {
  return query<RoleRow>(
    `SELECT r.id, r.role_key, r.name, r.description, r.is_system, r.is_all, m.template_id, t.name AS template_name, m.landing_route, COALESCE(m.scope_kind,'none') AS scope_kind, m.panel_id, p.label AS panel_label,
       (SELECT COUNT(*) FROM sky_staff_profiles sp WHERE sp.role_id = r.id) AS members
     FROM sky_admin_roles r LEFT JOIN sky_role_meta m ON m.role_id = r.id LEFT JOIN sky_role_templates t ON t.id = m.template_id LEFT JOIN sky_panels p ON p.id = m.panel_id ORDER BY r.is_all DESC, r.name`).catch(() => []);
}
export async function roleMeta(roleId: number) {
  return one<{ template_id: number | null; landing_route: string | null; scope_kind: string; panel_id: number | null }>("SELECT template_id, landing_route, scope_kind, panel_id FROM sky_role_meta WHERE role_id = ?", [roleId]).catch(() => null);
}

/* ── what a signed-in person's role means for the shell (read by rbac.ts on every admin request) ───────────────────────── */
export type RoleShell = { landing: string | null; panelModules: string[] | null };
export async function roleShell(roleId: number | null): Promise<RoleShell> {
  if (!roleId) return { landing: null, panelModules: null };
  const r = await one<{ landing_route: string | null; own_modules: string | null; own_active: number | null; door_modules: string | null }>(
    `SELECT m.landing_route, p.modules AS own_modules, p.is_active AS own_active,
       (SELECT dp.modules FROM sky_login_type_roles l JOIN sky_login_types lt ON lt.id = l.login_type_id AND lt.is_active = 1 JOIN sky_panels dp ON dp.id = lt.panel_id AND dp.is_active = 1
         WHERE l.role_id = ? ORDER BY lt.id LIMIT 1) AS door_modules
     FROM sky_admin_roles r LEFT JOIN sky_role_meta m ON m.role_id = r.id LEFT JOIN sky_panels p ON p.id = m.panel_id WHERE r.id = ?`, [roleId, roleId]).catch(() => null);
  // the role's own panel wins; otherwise the panel of the first active login type the role belongs to
  const modules = r?.own_modules && r.own_active ? r.own_modules : r?.door_modules ?? null;
  return { landing: validLanding(r?.landing_route) ?? null, panelModules: modules ? safeList(modules) : null };
}
export type Teams = { id: number; name: string; lead_user_id: number | null; members: number }[];
export const listTeams = (): Promise<Teams> =>
  query<Teams[number]>("SELECT t.id, t.name, t.lead_user_id, (SELECT COUNT(*) FROM sky_staff_scopes s WHERE s.scope_kind = 'team' AND s.scope_value = CAST(t.id AS CHAR)) AS members FROM sky_staff_teams t ORDER BY t.name").catch(() => []);

export type StaffRow = { user_id: number; name: string; email: string; status: string; role_id: number | null; role_name: string | null; template_name: string | null; scopes: string | null };
export function peopleWithRoles(): Promise<StaffRow[]> {
  return query<StaffRow>(
    `SELECT p.user_id, TRIM(CONCAT(u.firstname,' ',COALESCE(u.lastname,''))) AS name, u.email, p.status, p.role_id, r.name AS role_name, t.name AS template_name,
       (SELECT GROUP_CONCAT(CONCAT(s.scope_kind,': ',COALESCE(s.label, s.scope_value)) SEPARATOR ', ') FROM sky_staff_scopes s WHERE s.user_id = p.user_id) AS scopes
     FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id LEFT JOIN sky_admin_roles r ON r.id = p.role_id LEFT JOIN sky_role_meta m ON m.role_id = p.role_id LEFT JOIN sky_role_templates t ON t.id = m.template_id
     ORDER BY p.is_owner DESC, name LIMIT 300`).catch(() => []);
}

export async function personScopes(uid: number) {
  return query<{ scope_kind: string; scope_value: string; label: string | null }>("SELECT scope_kind, scope_value, label FROM sky_staff_scopes WHERE user_id = ?", [uid]).catch(() => []);
}
export async function setPersonScope(uid: number, kind: "office" | "city" | "team", value: string, label: string | null, by: number) {
  await exec("DELETE FROM sky_staff_scopes WHERE user_id = ? AND scope_kind = ?", [uid, kind]);
  if (value) await exec("INSERT INTO sky_staff_scopes (user_id, scope_kind, scope_value, label, set_by) VALUES (?,?,?,?,?)", [uid, kind, value.slice(0, 80), label?.slice(0, 120) ?? null, by]);
}
