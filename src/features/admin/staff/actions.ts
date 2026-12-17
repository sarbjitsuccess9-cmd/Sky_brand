"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, query, transaction } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, verifyPassword } from "@/lib/password";
import { checkPassword } from "@/lib/passwordPolicy";
import { revokeSessionsFor } from "@/lib/sessionRevoke";
import { createStaffInvite } from "./invite";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { createSession, requireRole } from "@/lib/session";
import { field } from "@/lib/utils";
import { requirePermission } from "../access";
import { audit, auditAs } from "../audit";
import { ACTIONS, ADMIN_MODULES, type Action } from "../modules";
import { getStaffAccess, hasPerm, type StaffAccess } from "../rbac";
import type { ActionResult } from "../types";
import { activeStaffSql, staffRowSql } from "./legacy";

const ok = (message: string): ActionResult => {
  revalidatePath("/admin", "layout");
  return { ok: true, message, ts: Date.now() };
};
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const int = (fd: FormData, name: string) => {
  const n = Number.parseInt(field(fd, name), 10);
  return Number.isFinite(n) ? n : 0;
};
const MODULE_KEYS = ADMIN_MODULES.map((m) => m.key);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const COL: Record<Action, string> = { view: "can_view", edit: "can_edit", delete: "can_delete", export: "can_export" };

async function actor() {
  const s = await requirePermission("staff", "edit");
  const a = (await getStaffAccess())!;
  return { s, a };
}

/** Can `a` hand out this permission? Only what they hold themselves (Owner / all-roles hold everything). */
const holds = (a: StaffAccess, module: string, action: Action) => a.isOwner || a.isAll || hasPerm(a, module, action);

type TargetRow = { user_id: number; is_owner: number; role_id: number | null; is_all: number | null; name: string; email: string; status: string };
async function target(uid: number): Promise<TargetRow | null> {
  return one<TargetRow>(
    `SELECT u.id AS user_id, COALESCE(p.is_owner, 1) AS is_owner, p.role_id, r.is_all, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, COALESCE(p.status,'active') AS status
     FROM users u LEFT JOIN sky_staff_profiles p ON p.user_id = u.id LEFT JOIN sky_admin_roles r ON r.id = p.role_id WHERE u.id = ? AND ${staffRowSql("u")}`,
    [uid],
  );
}

/** Ensure the legacy admin (no profile row yet) has one, so edits have something to write to. */
async function ensureProfile(uid: number, createdBy: number | null) {
  await exec(
    `INSERT IGNORE INTO sky_staff_profiles (user_id, role_id, is_owner, status, created_by)
     SELECT ?, (SELECT id FROM sky_admin_roles WHERE role_key = 'owner'), 1, 'active', ?`,
    [uid, createdBy],
  );
}

/** null = allowed, string = reason. */
function manageError(a: StaffAccess, t: TargetRow, opts: { allowSelf?: boolean } = {}): string | null {
  if (t.user_id === a.uid && !opts.allowSelf) return "You can't change your own access — ask another admin. (Staff can never escalate themselves.)";
  if (t.is_owner && !a.isOwner) return "Only an Owner can change an Owner.";
  if (t.is_all && !a.isAll) return "Only a Super admin or Owner can change someone with full access.";
  return null;
}

async function activeOwners(): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_staff_profiles WHERE is_owner = 1 AND status = 'active'");
  return Number(r?.n ?? 0);
}

async function roleFor(a: StaffAccess, roleId: number): Promise<{ role: { id: number; role_key: string; name: string; is_all: number }; error?: string } | { error: string }> {
  const role = await one<{ id: number; role_key: string; name: string; is_all: number }>("SELECT id, role_key, name, is_all FROM sky_admin_roles WHERE id = ?", [roleId]);
  if (!role) return { error: "Choose a role." };
  if (a.isOwner) return { role };
  if (role.role_key === "owner") return { error: "Only an Owner can make someone an Owner." };
  if (role.is_all) return a.isAll ? { role } : { error: "Only a Super admin or Owner can hand out full access." };
  const perms = await query<{ module: string; can_view: number; can_edit: number; can_delete: number; can_export: number }>("SELECT * FROM sky_admin_role_perms WHERE role_id = ?", [roleId]);
  for (const p of perms) for (const act of ACTIONS) if (p[COL[act] as "can_view"] === 1 && !holds(a, p.module, act)) return { error: `You can't assign "${role.name}" — it includes access you don't have yourself (${p.module} · ${act}).` };
  return { role };
}

/* ── Create / edit staff ──────────────────────────────────────────────────────── */
export async function createStaff(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const name = field(fd, "name");
  const email = field(fd, "email").toLowerCase();
  const mobile = field(fd, "mobile").replace(/[^\d+]/g, "").slice(0, 20);
  const title = field(fd, "job_title").slice(0, 80);
  const mode = field(fd, "mode") === "password" ? "password" : "invite";
  const password = field(fd, "password");
  if (name.length < 2) return fail("Add the person's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("That e-mail doesn't look right.");
  if (mobile && mobile.replace(/\D/g, "").length < 8) return fail("That mobile number looks too short.");
  const rr = await roleFor(a, int(fd, "role_id"));
  if ("error" in rr && !("role" in rr)) return fail(rr.error);
  const role = (rr as { role: { id: number; role_key: string; name: string; is_all: number } }).role;
  if (mode === "password") {
    const e = await checkPassword(password, { email, name, staff: true });
    if (e) return fail(e);
  }
  if (await one("SELECT id FROM users WHERE email = ? OR username = ?", [email, email])) return fail("A staff account with this e-mail already exists.");
  const [first, ...rest] = name.split(/\s+/);
  const hash = await hashPassword(mode === "password" ? password : randomBytes(24).toString("hex"));
  const uid = await transaction(async (conn) => {
    const r = await exec(
      "INSERT INTO users (firstname, lastname, username, email, user_type, password, `rank`, status, type, is_active) VALUES (?,?,?,?, 'admin', ?, 1, 1, 1, '1')",
      [first, rest.join(" "), email, email, hash],
      conn,
    );
    await exec(
      `INSERT INTO sky_staff_profiles (user_id, role_id, mobile, job_title, is_owner, status, must_reset, created_by, password_changed_at)
       VALUES (?,?,?,?,?,?,?,?, ?)`,
      [r.insertId, role.id, mobile || null, title || null, role.role_key === "owner" ? 1 : 0, mode === "invite" ? "invited" : "active", mode === "password" && fd.get("must_reset") ? 1 : 0, s.uid, mode === "password" ? new Date() : null],
      conn,
    );
    return r.insertId;
  });
  let q = "";
  if (mode === "invite") {
    const inv = await createStaffInvite(uid, "invite", { by: s.uid });
    if (inv.ok) q = `?invite=${encodeURIComponent(inv.token)}${inv.emailed ? "&mailed=1" : ""}`;
  }
  await audit({ action: "staff.create", module: "staff", targetType: "staff", targetId: uid, detail: `${name} <${email}> as ${role.name} (${mode})`, after: { role: role.name, mode } });
  revalidatePath("/admin", "layout");
  redirect(`/admin/staff/${uid}${q}`);
}

export async function updateStaffProfile(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t, { allowSelf: true });
  if (err) return fail(err);
  const name = field(fd, "name");
  const email = field(fd, "email").toLowerCase();
  const mobile = field(fd, "mobile").replace(/[^\d+]/g, "").slice(0, 20);
  if (name.length < 2) return fail("Add the person's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("That e-mail doesn't look right.");
  if (await one("SELECT id FROM users WHERE (email = ? OR username = ?) AND id <> ?", [email, email, uid])) return fail("That e-mail is already used by another account.");
  const [first, ...rest] = name.split(/\s+/);
  await ensureProfile(uid, s.uid);
  await exec("UPDATE users SET firstname = ?, lastname = ?, email = ?, username = ? WHERE id = ?", [first, rest.join(" "), email, email, uid]);
  await exec("UPDATE sky_staff_profiles SET mobile = ?, job_title = ?, notes = ? WHERE user_id = ?", [mobile || null, field(fd, "job_title").slice(0, 80) || null, field(fd, "notes").slice(0, 500) || null, uid]);
  await audit({ action: "staff.profile", module: "staff", targetType: "staff", targetId: uid, detail: `Updated ${name}`, before: { name: t.name, email: t.email }, after: { name, email } });
  return ok("Profile saved.");
}

export async function setStaffRole(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  const rr = await roleFor(a, int(fd, "role_id"));
  if (!("role" in rr)) return fail(rr.error);
  const role = rr.role;
  if (t.is_owner && role.role_key !== "owner" && (await activeOwners()) <= 1) return fail("This is the last Owner — make someone else an Owner first.");
  await ensureProfile(uid, s.uid);
  const before = await one<{ name: string }>("SELECT r.name FROM sky_staff_profiles p LEFT JOIN sky_admin_roles r ON r.id = p.role_id WHERE p.user_id = ?", [uid]);
  await exec("UPDATE sky_staff_profiles SET role_id = ?, is_owner = ? WHERE user_id = ?", [role.id, role.role_key === "owner" ? 1 : 0, uid]);
  await audit({ action: "staff.role", module: "staff", targetType: "staff", targetId: uid, detail: `${t.name}: ${before?.name ?? "no role"} → ${role.name}`, before: { role: before?.name }, after: { role: role.name } });
  return ok(`${t.name} is now ${role.name}.`);
}

/** Per-person exceptions. Form fields: `o.<module>.<action>` = "" (inherit) | "1" (grant) | "0" (deny). */
export async function saveStaffOverrides(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  if (t.is_owner) return fail("Owners always have full access — there is nothing to override.");
  const existing = await query<{ module: string; can_view: number | null; can_edit: number | null; can_delete: number | null; can_export: number | null }>("SELECT * FROM sky_staff_overrides WHERE user_id = ?", [uid]);
  const prev = new Map(existing.map((e) => [e.module, e]));
  const rows: { module: string; v: (number | null)[] }[] = [];
  for (const m of MODULE_KEYS) {
    const v = ACTIONS.map((act) => {
      const x = field(fd, `o.${m}.${act}`);
      return x === "1" ? 1 : x === "0" ? 0 : null;
    });
    // granting edit/delete/export needs view
    if (v.slice(1).some((x) => x === 1) && v[0] !== 1) v[0] = 1;
    if (v[0] === 0) { v[1] = v[2] = v[3] = null; }
    if (v.every((x) => x === null)) continue;
    // escalation check: only newly granted bits
    for (let i = 0; i < ACTIONS.length; i++) {
      const act = ACTIONS[i]!;
      const old = prev.get(m)?.[COL[act] as "can_view"] ?? null;
      if (v[i] === 1 && old !== 1 && !holds(a, m, act)) return fail(`You can't grant access you don't have yourself (${m} · ${act}).`);
    }
    rows.push({ module: m, v });
  }
  await ensureProfile(uid, s.uid);
  await transaction(async (conn) => {
    await exec("DELETE FROM sky_staff_overrides WHERE user_id = ?", [uid], conn);
    for (const r of rows) await exec("INSERT INTO sky_staff_overrides (user_id, module, can_view, can_edit, can_delete, can_export, updated_by) VALUES (?,?,?,?,?,?,?)", [uid, r.module, ...r.v, s.uid], conn);
  });
  await audit({ action: "staff.overrides", module: "staff", targetType: "staff", targetId: uid, detail: `${t.name}: ${rows.length} module exception${rows.length === 1 ? "" : "s"}`, before: existing, after: rows });
  return ok(rows.length ? `Saved ${rows.length} exception${rows.length === 1 ? "" : "s"} for ${t.name}.` : `${t.name} now follows the role exactly.`);
}

export async function suspendStaff(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  if (t.is_owner && (await activeOwners()) <= 1) return fail("This is the last Owner and can't be suspended.");
  const reason = field(fd, "reason").slice(0, 255) || null;
  await ensureProfile(uid, s.uid);
  await exec("UPDATE sky_staff_profiles SET status = 'suspended', suspended_reason = ?, suspended_at = NOW() WHERE user_id = ?", [reason, uid]);
  await audit({ action: "staff.suspend", module: "staff", targetType: "staff", targetId: uid, detail: `${t.name} suspended${reason ? ` — ${reason}` : ""}` });
  return ok(`${t.name} is suspended. They are signed out of the console right away.`);
}

export async function reactivateStaff(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  await ensureProfile(uid, s.uid);
  await exec("UPDATE sky_staff_profiles SET status = 'active', suspended_reason = NULL, suspended_at = NULL WHERE user_id = ?", [uid]);
  await audit({ action: "staff.reactivate", module: "staff", targetType: "staff", targetId: uid, detail: `${t.name} reactivated` });
  return ok(`${t.name} can sign in again.`);
}

export async function forcePasswordReset(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t, { allowSelf: true });
  if (err) return fail(err);
  await ensureProfile(uid, s.uid);
  await exec("UPDATE sky_staff_profiles SET must_reset = 1 WHERE user_id = ?", [uid]);
  await audit({ action: "staff.force_reset", module: "staff", targetType: "staff", targetId: uid, detail: `${t.name} must choose a new password at next sign-in` });
  return ok(`${t.name} will be asked for a new password at their next visit.`);
}

export async function setStaffPassword(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  const pw = field(fd, "password");
  const e = await checkPassword(pw, { email: t.email, name: t.name, staff: true });
  if (e) return fail(e);
  await ensureProfile(uid, s.uid);
  await exec("UPDATE users SET password = ? WHERE id = ?", [await hashPassword(pw), uid]);
  await revokeSessionsFor("admin", uid, { by: s.uid, reason: "Password set by an administrator" });
  await exec("UPDATE sky_staff_profiles SET must_reset = ?, password_changed_at = NOW() WHERE user_id = ?", [fd.get("must_reset") ? 1 : 0, uid]);
  await audit({ action: "staff.password_set", module: "staff", targetType: "staff", targetId: uid, detail: `New password set for ${t.name}` });
  return ok("Password set. Share it with them in person — it isn't stored anywhere readable.");
}

/** "Send invite / reset link": a fresh one-time link. New people (invite pending) get a 7-day invite; everyone else a 30-minute reset link. Their current password and sessions stay until they use it. */
export async function reissueInvite(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  if (!await allowShared(`staff-link:${s.uid}`, 20, 60 * 60_000)) return fail("That is a lot of links in an hour. Wait a little.");
  await ensureProfile(uid, s.uid);
  const inv = await createStaffInvite(uid, t.status === "invited" ? "invite" : "reset", { by: s.uid });
  if (!inv.ok) return fail(inv.error);
  revalidatePath("/admin", "layout");
  redirect(`/admin/staff/${uid}?invite=${encodeURIComponent(inv.token)}${inv.emailed ? "&mailed=1" : ""}`);
}

export async function deleteStaff(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { a } = await actor();
  const uid = int(fd, "uid");
  const t = await target(uid);
  if (!t) return fail("Staff member not found.");
  const err = manageError(a, t);
  if (err) return fail(err);
  if (t.is_owner) return fail("Owners can't be deleted. Remove the Owner role first.");
  await transaction(async (conn) => {
    await exec("DELETE FROM sky_staff_overrides WHERE user_id = ?", [uid], conn);
    await exec("DELETE FROM sky_staff_profiles WHERE user_id = ?", [uid], conn);
    await exec(`DELETE FROM users WHERE id = ? AND ${staffRowSql("")}`, [uid], conn);
  });
  await audit({ action: "staff.delete", module: "staff", targetType: "staff", targetId: uid, detail: `Deleted ${t.name} <${t.email}>` });
  revalidatePath("/admin", "layout");
  redirect("/admin/staff");
}

/* ── Roles ────────────────────────────────────────────────────────────────────── */
export async function saveRole(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const id = int(fd, "id");
  const name = field(fd, "name").slice(0, 80);
  const description = field(fd, "description").slice(0, 255);
  if (name.length < 2) return fail("Give the role a name.");
  const existing = id ? await one<{ id: number; role_key: string; name: string; is_system: number; is_all: number }>("SELECT id, role_key, name, is_system, is_all FROM sky_admin_roles WHERE id = ?", [id]) : null;
  if (id && !existing) return fail("Role not found.");
  if (existing?.is_all) return fail(`${existing.name} has full access by design and can't be edited.`);
  if (await one("SELECT id FROM sky_admin_roles WHERE name = ? AND id <> ?", [name, id])) return fail("A role with this name already exists.");
  const oldPerms = existing ? await query<{ module: string; can_view: number; can_edit: number; can_delete: number; can_export: number }>("SELECT * FROM sky_admin_role_perms WHERE role_id = ?", [id]) : [];
  const old = new Map(oldPerms.map((p) => [p.module, p]));
  const rows: { module: string; v: number[] }[] = [];
  for (const m of MODULE_KEYS) {
    const v = ACTIONS.map((act) => (field(fd, `p.${m}.${act}`) === "1" ? 1 : 0));
    if (v.slice(1).some(Boolean)) v[0] = 1;
    if (!v[0]) continue;
    for (let i = 0; i < ACTIONS.length; i++) {
      const act = ACTIONS[i]!;
      if (v[i] && !old.get(m)?.[COL[act] as "can_view"] && !holds(a, m, act)) return fail(`You can't give access you don't have yourself (${m} · ${act}).`);
    }
    rows.push({ module: m, v });
  }
  let rid = id;
  await transaction(async (conn) => {
    if (existing) {
      await exec("UPDATE sky_admin_roles SET name = ?, description = ? WHERE id = ?", [existing.is_system ? existing.name : name, description || null, id], conn);
    } else {
      const key = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "role"}_${randomBytes(2).toString("hex")}`;
      rid = (await exec("INSERT INTO sky_admin_roles (role_key, name, description, is_system, is_all, created_by) VALUES (?,?,?,0,0,?)", [key, name, description || null, s.uid], conn)).insertId;
    }
    await exec("DELETE FROM sky_admin_role_perms WHERE role_id = ?", [rid], conn);
    for (const r of rows) await exec("INSERT INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export) VALUES (?,?,?,?,?,?)", [rid, r.module, ...r.v], conn);
  });
  await audit({ action: existing ? "role.update" : "role.create", module: "staff", targetType: "role", targetId: rid, detail: `${name}: ${rows.length} modules`, before: oldPerms.length ? oldPerms : undefined, after: rows });
  revalidatePath("/admin", "layout");
  if (!existing) redirect(`/admin/roles/${rid}`);
  return ok(`${name} saved — applies to everyone with this role straight away.`);
}

export async function cloneRole(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { s, a } = await actor();
  const id = int(fd, "id");
  const src = await one<{ id: number; name: string; is_all: number }>("SELECT id, name, is_all FROM sky_admin_roles WHERE id = ?", [id]);
  if (!src) return fail("Role not found.");
  if (src.is_all) return fail("Full-access roles can't be copied. Build a role from scratch instead.");
  for (const p of await query<{ module: string; can_view: number; can_edit: number; can_delete: number; can_export: number }>("SELECT * FROM sky_admin_role_perms WHERE role_id = ?", [id]))
    for (const act of ACTIONS) if (p[COL[act] as "can_view"] && !holds(a, p.module, act)) return fail("This role includes access you don't have yourself, so you can't copy it.");
  let name = `${src.name} (copy)`;
  for (let i = 2; await one("SELECT id FROM sky_admin_roles WHERE name = ?", [name]); i++) name = `${src.name} (copy ${i})`;
  const rid = await transaction(async (conn) => {
    const r = await exec("INSERT INTO sky_admin_roles (role_key, name, description, is_system, is_all, created_by) SELECT ?, ?, description, 0, 0, ? FROM sky_admin_roles WHERE id = ?", [`copy_${randomBytes(4).toString("hex")}`, name, s.uid, id], conn);
    await exec("INSERT INTO sky_admin_role_perms (role_id, module, can_view, can_edit, can_delete, can_export) SELECT ?, module, can_view, can_edit, can_delete, can_export FROM sky_admin_role_perms WHERE role_id = ?", [r.insertId, id], conn);
    return r.insertId;
  });
  await audit({ action: "role.create", module: "staff", targetType: "role", targetId: rid, detail: `Copied ${src.name} → ${name}` });
  revalidatePath("/admin", "layout");
  redirect(`/admin/roles/${rid}`);
}

export async function deleteRole(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor();
  const id = int(fd, "id");
  const r = await one<{ name: string; is_system: number }>("SELECT name, is_system FROM sky_admin_roles WHERE id = ?", [id]);
  if (!r) return fail("Role not found.");
  if (r.is_system) return fail("Built-in roles can't be deleted.");
  const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_staff_profiles WHERE role_id = ?", [id]);
  if (Number(n?.n)) return fail(`${n!.n} staff member(s) still have this role. Move them to another role first.`);
  await transaction(async (conn) => {
    await exec("DELETE FROM sky_admin_role_perms WHERE role_id = ?", [id], conn);
    await exec("DELETE FROM sky_admin_roles WHERE id = ?", [id], conn);
  });
  await audit({ action: "role.delete", module: "staff", targetType: "role", targetId: id, detail: `Deleted role ${r.name}` });
  revalidatePath("/admin", "layout");
  redirect("/admin/roles");
}

/* ── My account (any signed-in staff) ─────────────────────────────────────────── */
export async function changeOwnPassword(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireRole("admin", "/admin/account");
  if (!await allowShared(`admin-pw:${s.uid}`, 8, 10 * 60_000)) return fail("Too many tries. Wait a few minutes.");
  const cur = field(fd, "current");
  const pw = field(fd, "password");
  if (pw !== field(fd, "confirm")) return fail("The two new passwords don't match.");
  const e = await checkPassword(pw, { email: s.email, name: s.name, staff: true });
  if (e) return fail(e);
  const u = await one<{ password: string }>(`SELECT password FROM users WHERE id = ? AND ${staffRowSql("")}`, [s.uid]);
  if (!u || !(await verifyPassword(cur, u.password)).ok) return fail("Your current password isn't right.");
  if (cur === pw) return fail("Pick a password you haven't used just now.");
  await exec("UPDATE users SET password = ? WHERE id = ?", [await hashPassword(pw), s.uid]);
  await exec("UPDATE sky_staff_profiles SET must_reset = 0, password_changed_at = NOW() WHERE user_id = ?", [s.uid]);
  await audit({ action: "staff.password_change", module: "staff", targetType: "staff", targetId: s.uid, detail: "Changed own password" });
  // every OTHER browser is signed out; this one gets a fresh sign-in
  await revokeSessionsFor("admin", s.uid, { by: s.uid, reason: "Password changed", keepNewest: true });
  await createSession({ uid: s.uid, role: "admin", name: s.name, email: s.email });
  revalidatePath("/admin", "layout");
  return ok("Password changed.");
}

export async function updateOwnProfile(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireRole("admin", "/admin/account");
  const name = field(fd, "name");
  const mobile = field(fd, "mobile").replace(/[^\d+]/g, "").slice(0, 20);
  if (name.length < 2) return fail("Add your name.");
  const [first, ...rest] = name.split(/\s+/);
  await exec("UPDATE users SET firstname = ?, lastname = ? WHERE id = ?", [first, rest.join(" "), s.uid]);
  await exec("UPDATE sky_staff_profiles SET mobile = ? WHERE user_id = ?", [mobile || null, s.uid]);
  await audit({ action: "staff.profile", module: "staff", targetType: "staff", targetId: s.uid, detail: "Updated own profile" });
  return ok("Saved. Your new name shows after you sign in again.");
}

/** Hide / show dashboard widgets for me (stored in my profile prefs). */
export async function saveMyWidgets(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireRole("admin", "/admin");
  const hidden = fd.getAll("hidden").map(String).filter((x) => /^[a-z0-9_-]{1,40}$/.test(x));
  const cur = await one<{ prefs: string | null }>("SELECT prefs FROM sky_staff_profiles WHERE user_id = ?", [s.uid]);
  let prefs: Record<string, unknown> = {};
  try { prefs = cur?.prefs ? JSON.parse(cur.prefs) : {}; } catch { /* ignore */ }
  prefs.hiddenWidgets = hidden;
  await ensureProfile(s.uid, null);
  await exec("UPDATE sky_staff_profiles SET prefs = ? WHERE user_id = ?", [JSON.stringify(prefs), s.uid]);
  return ok("Dashboard updated.");
}

/** Public: a staff member opens their invite link and chooses a password. */
export async function acceptInvite(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const token = field(fd, "token");
  const pw = field(fd, "password");
  if (!await allowShared(`admin-invite:${await clientIp()}`, 10, 10 * 60_000)) return fail("Too many tries. Wait a few minutes.");
  if (pw !== field(fd, "confirm")) return fail("The two passwords don't match.");
  const p0 = await one<{ email: string; name: string }>(`SELECT u.email, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id WHERE p.invite_hash = ?`, [sha256(token)]);
  const e = await checkPassword(pw, { email: p0?.email, name: p0?.name, staff: true });
  if (e) return fail(e);
  const p = await one<{ user_id: number; email: string; name: string; role_name: string | null }>(
    `SELECT p.user_id, u.email, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, r.name AS role_name
     FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id LEFT JOIN sky_admin_roles r ON r.id = p.role_id
     WHERE p.invite_hash = ? AND p.invite_expires_at > NOW() AND p.status = 'invited' AND ${activeStaffSql("u")}`,
    [sha256(token)],
  );
  if (!p) return fail("This invite link has expired or was already used. Ask for a new one.");
  await exec("UPDATE users SET password = ?, last_login = NOW() WHERE id = ?", [await hashPassword(pw), p.user_id]);
  await exec("UPDATE sky_staff_profiles SET status = 'active', invite_hash = NULL, invite_expires_at = NULL, must_reset = 0, password_changed_at = NOW(), last_login_at = NOW(), last_login_ip = ? WHERE user_id = ?", [await clientIp(), p.user_id]);
  await exec("INSERT INTO sky_staff_logins (user_id, login, success, reason, ip, user_agent) VALUES (?,?,1,'invite_accepted',?,NULL)", [p.user_id, p.email, await clientIp()]);
  await auditAs({ id: p.user_id, name: p.name, email: p.email, role: p.role_name ?? undefined }, { action: "staff.invite_accepted", module: "staff", targetType: "staff", targetId: p.user_id, detail: "Accepted invite and set a password" });
  await revokeSessionsFor("admin", p.user_id, { reason: "Password set from an invite", keepNewest: true });
  await createSession({ uid: p.user_id, role: "admin", name: p.name, email: p.email });
  redirect("/admin");
}
