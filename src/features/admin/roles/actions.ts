"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exec, one, query, transaction } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import { requirePermission } from "../access";
import { audit } from "../audit";
import { ACTIONS, type Action } from "../modules";
import { getStaffAccess, hasPerm, type StaffAccess } from "../rbac";
import { createStaffInvite } from "../staff/invite";
import type { ActionResult } from "../types";
import { MODULE_KEYS, getTemplate, validLanding, type PermMap } from "./service";

// No-code roles: everything an Owner needs to create a role, a panel, a sign-in door and a person without code.
// Escalation rule (same as Staff & roles): you can only hand out access you hold yourself.
const ok = (message: string, extra: Record<string, unknown> = {}): ActionResult & Record<string, unknown> => { revalidatePath("/admin", "layout"); return { ok: true, message, ts: Date.now(), ...extra }; };
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const int = (fd: FormData, n: string) => { const v = Number.parseInt(field(fd, n), 10); return Number.isFinite(v) ? v : 0; };
const COL: Record<Action, string> = { view: "can_view", edit: "can_edit", delete: "can_delete", export: "can_export" };
const SCOPES = ["none", "office", "city", "team"] as const;

async function actor() {
  const s = await requirePermission("staff", "edit");
  const a = (await getStaffAccess())!;
  return { s, a };
}
const holds = (a: StaffAccess, m: string, act: Action) => a.isOwner || a.isAll || hasPerm(a, m, act);
function missing(a: StaffAccess, perms: PermMap): string | null {
  for (const [m, acts] of Object.entries(perms)) for (const act of acts) if (!holds(a, m, act)) return `${m} · ${act}`;
  return null;
}
const keyFor = (name: string) => `${slugify(name).replace(/-/g, "_").slice(0, 28) || "role"}_${randomBytes(2).toString("hex")}`;

/* ── templates → roles ─────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function createRoleFromTemplateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const t = await getTemplate(int(fd, "template_id"));
  if (!t) return fail("Template not found.");
  const name = (field(fd, "name") || t.name).slice(0, 80);
  if (name.length < 2) return fail("Give the role a name.");
  if (await one("SELECT id FROM sky_admin_roles WHERE name = ?", [name])) return fail(`A role called "${name}" already exists. Pick another name, or assign that role to people directly.`);
  const gap = missing(a, t.perms);
  if (gap) return fail(`You can't create this role: it includes access you don't have yourself (${gap}).`);
  let rid = 0;
  await transaction(async (conn) => {
    rid = (await exec("INSERT INTO sky_admin_roles (role_key, name, description, is_system, is_all, created_by) VALUES (?,?,?,0,0,?)", [keyFor(name), name, t.description, s.uid], conn)).insertId;
    for (const [m, acts] of Object.entries(t.perms)) {
      const v = ACTIONS.map((x) => (acts.includes(x) ? 1 : 0));
      await exec("INSERT INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export) VALUES (?,?,?,?,?,?)", [rid, m, ...v], conn);
    }
    await exec("INSERT INTO sky_role_meta (role_id, template_id, landing_route, scope_kind) VALUES (?,?,?,?)", [rid, t.id, validLanding(t.landing_route), t.scope_kind], conn);
  });
  await audit({ action: "role.create_from_template", module: "staff", targetType: "role", targetId: rid, detail: `${name} from template ${t.name}`, after: t.perms });
  return ok(`Role "${name}" created from the ${t.name} template. Next, invite someone into it.`, { roleId: rid });
}

export async function saveTemplateFromRoleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s } = await actor();
  const role = await one<{ id: number; name: string; is_all: number; description: string | null }>("SELECT id, name, is_all, description FROM sky_admin_roles WHERE id = ?", [int(fd, "role_id")]);
  if (!role) return fail("Role not found.");
  if (role.is_all) return fail("Full-access roles can't become templates.");
  const name = (field(fd, "name") || role.name).slice(0, 80);
  if (await one("SELECT id FROM sky_role_templates WHERE name = ?", [name])) return fail("A template with this name already exists.");
  const rows = await query<{ module: string; can_view: number; can_edit: number; can_delete: number; can_export: number }>("SELECT * FROM sky_admin_role_perms WHERE role_id = ?", [role.id]);
  const perms: Record<string, string> = {};
  for (const r of rows) perms[r.module] = ACTIONS.filter((x) => (r as unknown as Record<string, number>)[COL[x]] === 1).join(",");
  const meta = await one<{ landing_route: string | null; scope_kind: string }>("SELECT landing_route, scope_kind FROM sky_role_meta WHERE role_id = ?", [role.id]);
  const r = await exec("INSERT INTO sky_role_templates (tpl_key, name, description, icon, perms, landing_route, scope_kind, is_system, sort_order) VALUES (?,?,?,?,?,?,?,0,200)",
    [`c_${randomBytes(4).toString("hex")}`, name, (field(fd, "description") || role.description || "").slice(0, 300) || null, "users", JSON.stringify(perms), validLanding(meta?.landing_route) ?? "/admin/desk", SCOPES.includes((meta?.scope_kind ?? "none") as never) ? meta?.scope_kind ?? "none" : "none"]);
  await audit({ action: "role.template_save", module: "staff", targetType: "template", targetId: r.insertId, detail: name });
  void s;
  return ok(`Saved "${name}" as a template.`);
}

export async function deleteTemplateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor();
  const t = await getTemplate(int(fd, "template_id"));
  if (!t) return fail("Template not found.");
  if (t.is_system) return fail("Built-in templates can't be deleted. You can still create roles from them and change the roles.");
  await exec("DELETE FROM sky_role_templates WHERE id = ?", [t.id]);
  await audit({ action: "role.template_delete", module: "staff", targetType: "template", targetId: t.id, detail: t.name });
  return ok("Template deleted. Roles made from it stay as they are.");
}

/* ── per-role experience: landing page, scope kind, panel ──────────────────────────────────────────────────────────────── */
export async function saveRoleMetaAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { a } = await actor();
  const role = await one<{ id: number; name: string; is_all: number; role_key: string }>("SELECT id, name, is_all, role_key FROM sky_admin_roles WHERE id = ?", [int(fd, "role_id")]);
  if (!role) return fail("Role not found.");
  if (role.role_key === "owner") return fail("The Owner role always sees everything.");
  if (role.is_all && !a.isAll) return fail("Only a Super admin or Owner can change a full-access role.");
  const landing = field(fd, "landing_route");
  if (landing && !validLanding(landing)) return fail("Choose a landing page from the list.");
  const scope = field(fd, "scope_kind");
  if (!SCOPES.includes(scope as never)) return fail("Choose a scope.");
  const panelId = int(fd, "panel_id") || null;
  if (panelId && !(await one("SELECT id FROM sky_panels WHERE id = ?", [panelId]))) return fail("Panel not found.");
  await exec(
    `INSERT INTO sky_role_meta (role_id, landing_route, scope_kind, panel_id) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE landing_route = VALUES(landing_route), scope_kind = VALUES(scope_kind), panel_id = VALUES(panel_id)`, [role.id, landing || null, scope, panelId]);
  await audit({ action: "role.meta", module: "staff", targetType: "role", targetId: role.id, detail: `${role.name}: landing ${landing || "default"}, scope ${scope}, panel ${panelId ?? "none"}` });
  return ok("Saved. People with this role see it on their next page load.");
}

/* ── panels ────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function savePanelAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const id = int(fd, "id");
  const label = field(fd, "label").slice(0, 80);
  if (label.length < 2) return fail("Give the panel a name.");
  const modules = fd.getAll("modules").map(String).filter((m) => MODULE_KEYS.includes(m));
  if (!modules.length) return fail("Pick at least one module.");
  const gap = modules.find((m) => !holds(a, m, "view"));
  if (gap) return fail(`You can't put a module in a panel that you can't open yourself (${gap}).`);
  if (await one("SELECT id FROM sky_panels WHERE label = ? AND id <> ?", [label, id])) return fail("A panel with this name already exists.");
  const desc = field(fd, "description").slice(0, 300) || null;
  if (id) {
    if (!(await one("SELECT id FROM sky_panels WHERE id = ?", [id]))) return fail("Panel not found.");
    await exec("UPDATE sky_panels SET label = ?, description = ?, modules = ?, is_active = ? WHERE id = ?", [label, desc, JSON.stringify(modules), fd.get("is_active") ? 1 : 0, id]);
  } else {
    await exec("INSERT INTO sky_panels (panel_key, label, description, modules, created_by) VALUES (?,?,?,?,?)", [keyFor(label), label, desc, JSON.stringify(modules), s.uid]);
  }
  await audit({ action: id ? "panel.update" : "panel.create", module: "staff", targetType: "panel", targetId: id || undefined, detail: `${label}: ${modules.length} modules`, after: modules });
  return ok(id ? "Panel saved. It applies to everyone who uses it right away." : "Panel created. Attach it to a role or a login type.");
}
export async function deletePanelAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor();
  const id = int(fd, "id");
  const used = await one<{ n: number }>("SELECT (SELECT COUNT(*) FROM sky_role_meta WHERE panel_id = ?) + (SELECT COUNT(*) FROM sky_login_types WHERE panel_id = ?) AS n", [id, id]);
  if (Number(used?.n ?? 0) > 0) return fail("This panel is still used by a role or a login type. Detach it first.");
  await exec("DELETE FROM sky_panels WHERE id = ?", [id]);
  await audit({ action: "panel.delete", module: "staff", targetType: "panel", targetId: id });
  return ok("Panel deleted.");
}

/* ── login types ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
const RESERVED = new Set(["admin", "login", "api", "staff", "engine", "seller", "network", "franchise", "pro", "static", "www"]);
export async function saveLoginTypeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const id = int(fd, "id");
  const label = field(fd, "label").slice(0, 80);
  if (label.length < 2) return fail("Give the login type a name.");
  const slug = (field(fd, "slug") || slugify(label)).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug) || RESERVED.has(slug)) return fail("The web address needs 3 to 40 letters, numbers or dashes, and can't be a reserved word.");
  if (await one("SELECT id FROM sky_login_types WHERE slug = ? AND id <> ?", [slug, id])) return fail("That web address is taken.");
  const landing = validLanding(field(fd, "landing_route")) ?? "/admin";
  const panelId = int(fd, "panel_id") || null;
  const roleIds = [...new Set(fd.getAll("role_ids").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))];
  if (!roleIds.length) return fail("Choose which roles can use this door.");
  const roles = await query<{ id: number; name: string; role_key: string; is_all: number }>(`SELECT id, name, role_key, is_all FROM sky_admin_roles WHERE id IN (${roleIds.map(() => "?").join(",")})`, roleIds);
  if (roles.length !== roleIds.length) return fail("One of the roles no longer exists.");
  if (roles.some((r) => r.role_key === "owner" || r.is_all) && !a.isOwner) return fail("Only an Owner can open a sign-in door for full-access roles.");
  const tagline = field(fd, "tagline").slice(0, 200) || null;
  let lid = id;
  await transaction(async (conn) => {
    if (id) await exec("UPDATE sky_login_types SET slug = ?, label = ?, tagline = ?, landing_route = ?, panel_id = ?, is_active = ? WHERE id = ?", [slug, label, tagline, landing, panelId, fd.get("is_active") ? 1 : 0, id], conn);
    else lid = (await exec("INSERT INTO sky_login_types (slug, label, tagline, landing_route, panel_id, created_by) VALUES (?,?,?,?,?,?)", [slug, label, tagline, landing, panelId, s.uid], conn)).insertId;
    await exec("DELETE FROM sky_login_type_roles WHERE login_type_id = ?", [lid], conn);
    for (const r of roleIds) await exec("INSERT INTO sky_login_type_roles (login_type_id, role_id) VALUES (?,?)", [lid, r], conn);
  });
  await audit({ action: id ? "login_type.update" : "login_type.create", module: "staff", targetType: "login_type", targetId: lid, detail: `${label} (/staff/${slug}) for ${roles.map((r) => r.name).join(", ")}` });
  return ok(`Saved. People sign in at /staff/${slug}.`);
}
export async function deleteLoginTypeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor();
  const id = int(fd, "id");
  await transaction(async (conn) => { await exec("DELETE FROM sky_login_type_roles WHERE login_type_id = ?", [id], conn); await exec("DELETE FROM sky_login_types WHERE id = ?", [id], conn); });
  await audit({ action: "login_type.delete", module: "staff", targetType: "login_type", targetId: id });
  return ok("Login type deleted.");
}

/* ── teams + scopes ────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function saveTeamAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor();
  const name = field(fd, "name").slice(0, 80);
  if (name.length < 2) return fail("Give the team a name.");
  if (await one("SELECT id FROM sky_staff_teams WHERE name = ?", [name])) return fail("A team with this name exists.");
  await exec("INSERT INTO sky_staff_teams (name) VALUES (?)", [name]);
  await audit({ action: "team.create", module: "staff", detail: name });
  return ok("Team created.");
}
export async function deleteTeamAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor();
  const id = int(fd, "id");
  const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_staff_scopes WHERE scope_kind = 'team' AND scope_value = ?", [String(id)]);
  if (Number(n?.n ?? 0) > 0) return fail("People are still in this team. Move them first.");
  await exec("DELETE FROM sky_staff_teams WHERE id = ?", [id]);
  return ok("Team deleted.");
}

async function resolveScope(kind: string, value: string): Promise<{ ok: true; value: string; label: string | null } | { ok: false; error: string }> {
  if (kind === "office") {
    const o = await one<{ id: number; name: string }>("SELECT id, name FROM sky_offices WHERE id = ? AND is_active = 1", [Number(value) || 0]);
    return o ? { ok: true, value: String(o.id), label: o.name } : { ok: false, error: "Choose an office." };
  }
  if (kind === "team") {
    const t = await one<{ id: number; name: string }>("SELECT id, name FROM sky_staff_teams WHERE id = ?", [Number(value) || 0]);
    return t ? { ok: true, value: String(t.id), label: t.name } : { ok: false, error: "Choose a team." };
  }
  if (kind === "city") {
    const c = value.trim().replace(/\s+/g, " ").slice(0, 80);
    return c.length >= 2 ? { ok: true, value: c, label: c } : { ok: false, error: "Type the city." };
  }
  return { ok: false, error: "Choose a scope." };
}

export async function setScopeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const kind = field(fd, "scope_kind");
  const t = await one<{ is_owner: number; is_all: number | null }>("SELECT p.is_owner, r.is_all FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id WHERE p.user_id = ?", [uid]);
  if (!t) return fail("Staff member not found.");
  if (uid === s.uid) return fail("You can't change your own scope.");
  if ((t.is_owner || t.is_all) && !a.isOwner) return fail("Only an Owner can change the scope of an Owner or full-access person.");
  if (!["office", "city", "team"].includes(kind)) return fail("Choose a scope.");
  const value = field(fd, "scope_value");
  if (!value) {
    await exec("DELETE FROM sky_staff_scopes WHERE user_id = ? AND scope_kind = ?", [uid, kind]);
    await audit({ action: "staff.scope_clear", module: "staff", targetType: "staff", targetId: uid, detail: kind });
    return ok("Scope removed. This person is no longer limited by it.");
  }
  const sc = await resolveScope(kind, value);
  if (!sc.ok) return fail(sc.error);
  await exec("DELETE FROM sky_staff_scopes WHERE user_id = ? AND scope_kind = ?", [uid, kind]);
  await exec("INSERT INTO sky_staff_scopes (user_id, scope_kind, scope_value, label, set_by) VALUES (?,?,?,?,?)", [uid, kind, sc.value, sc.label, s.uid]);
  await audit({ action: "staff.scope_set", module: "staff", targetType: "staff", targetId: uid, detail: `${kind}: ${sc.label}` });
  return ok(`Scope set to ${sc.label}.`);
}

/* ── invite a person into a role (create → invite → sign in) ───────────────────────────────────────────────────────────── */
export async function inviteWithRoleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const name = field(fd, "name").slice(0, 120);
  const email = field(fd, "email").toLowerCase();
  const mobile = field(fd, "mobile").replace(/[^\d+]/g, "").slice(0, 20);
  if (name.length < 2) return fail("Add the person's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("That e-mail doesn't look right.");
  const role = await one<{ id: number; name: string; role_key: string; is_all: number; scope_kind: string | null }>(
    "SELECT r.id, r.name, r.role_key, r.is_all, m.scope_kind FROM sky_admin_roles r LEFT JOIN sky_role_meta m ON m.role_id = r.id WHERE r.id = ?", [int(fd, "role_id")]);
  if (!role) return fail("Choose a role.");
  if (!a.isOwner) {
    if (role.role_key === "owner") return fail("Only an Owner can make someone an Owner.");
    if (role.is_all && !a.isAll) return fail("Only a Super admin or Owner can hand out full access.");
    const perms = await query<{ module: string; can_view: number; can_edit: number; can_delete: number; can_export: number }>("SELECT * FROM sky_admin_role_perms WHERE role_id = ?", [role.id]);
    for (const p of perms) for (const act of ACTIONS) if ((p as unknown as Record<string, number>)[COL[act]] === 1 && !holds(a, p.module, act)) return fail(`You can't assign "${role.name}": it includes access you don't have yourself (${p.module} · ${act}).`);
  }
  const kind = role.scope_kind && role.scope_kind !== "none" ? role.scope_kind : "";
  let scope: { value: string; label: string | null } | null = null;
  if (kind) {
    const sc = await resolveScope(kind, field(fd, "scope_value"));
    if (!sc.ok) return fail(`${role.name} works within a ${kind}. ${sc.error}`);
    scope = sc;
  }
  if (await one("SELECT id FROM users WHERE email = ? OR username = ?", [email, email])) return fail("An account with this e-mail already exists. Open it under Staff and change its role there.");
  const [first, ...rest] = name.split(/\s+/);
  const hash = await hashPassword(randomBytes(24).toString("hex")); // nobody knows it; the person chooses their own through the invite link
  const uid = await transaction(async (conn) => {
    const r = await exec("INSERT INTO users (firstname, lastname, username, email, user_type, password, `rank`, status, type, is_active) VALUES (?,?,?,?, 'admin', ?, 1, 1, 1, '1')", [first, rest.join(" "), email, email, hash], conn);
    await exec("INSERT INTO sky_staff_profiles (user_id, role_id, mobile, job_title, is_owner, status, must_reset, created_by) VALUES (?,?,?,?,?, 'invited', 0, ?)", [r.insertId, role.id, mobile || null, role.name.slice(0, 80), role.role_key === "owner" ? 1 : 0, s.uid], conn);
    if (scope) await exec("INSERT INTO sky_staff_scopes (user_id, scope_kind, scope_value, label, set_by) VALUES (?,?,?,?,?)", [r.insertId, kind, scope.value, scope.label, s.uid], conn);
    return r.insertId;
  });
  const inv = await createStaffInvite(uid, "invite", { by: s.uid });
  await audit({ action: "staff.create", module: "staff", targetType: "staff", targetId: uid, detail: `${name} <${email}> as ${role.name} (invite)${scope ? `, ${kind}: ${scope.label}` : ""}`, after: { role: role.name } });
  if (!inv.ok) return fail(`The account was created but the invite failed: ${inv.error}. Open Staff and send a new link.`);
  return ok(inv.emailed ? `Invite e-mailed to ${email}. They choose their own password.` : `Account created. E-mail is not set up, so copy the link below and send it yourself.`, { link: inv.link, uid });
}

