"use server";

import { exec, one, query } from "@/lib/db";
import { field } from "@/lib/utils";
import { audit } from "@/features/admin/audit";
import { notify } from "@/features/notifications/notify";
import { emitEvent } from "@/features/automation/emit";
import type { ActionResult } from "@/features/admin/types";
import { actor, csvList, dateOr, fail, int, mayManage, num, ok, revokeStaffSessions, staffName } from "./common";
import { saveSetting, SETTING_KEYS } from "./settings";

const P = "/admin/positions";
const KEY = /^[a-z][a-z0-9_]{1,38}$/;
const SECTIONS = ["org", "approvals", "atrisk", "team", "queue", "loans", "followups", "score", "notices", "training"];

/* ── Positions ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function savePosition(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { uid } = await actor("positions", "edit");
  const id = int(fd, "id");
  const name = field(fd, "name").slice(0, 80);
  const rank = int(fd, "rank_level");
  const key = field(fd, "pos_key").toLowerCase();
  const parent = int(fd, "parent_id") || null;
  if (name.length < 2) return fail("Give the position a name.");
  if (rank < 1 || rank > 20) return fail("Rank is 1 (most senior) to 20.");
  if (!id && !KEY.test(key)) return fail("Key: lowercase letters, numbers and _ (e.g. senior_agent).");
  if (parent && parent === id) return fail("A position cannot report to itself.");
  const sections = csvList(fd.getAll("sections").map(String).join(",")).filter((s) => SECTIONS.includes(s)).join(",");
  const role = int(fd, "default_role_id") || null;
  const flags = [field(fd, "requires_2fa") === "on" ? 1 : 0, field(fd, "can_approve") === "on" ? 1 : 0, field(fd, "can_take_over") === "on" ? 1 : 0, field(fd, "can_break_glass") === "on" ? 1 : 0, field(fd, "is_active") === "off" ? 0 : 1];
  if (id) {
    const before = await one("SELECT * FROM sky_positions WHERE id = ?", [id]);
    if (!before) return fail("Position not found.");
    await exec(
      "UPDATE sky_positions SET name=?, rank_level=?, parent_id=?, description=?, default_role_id=?, requires_2fa=?, can_approve=?, can_take_over=?, can_break_glass=?, is_active=?, desk_sections=? WHERE id=?",
      [name, rank, parent, field(fd, "description").slice(0, 300) || null, role, flags[0], flags[1], flags[2], flags[3], flags[4], sections, id],
    );
    await audit({ action: "position.update", module: "positions", targetType: "position", targetId: id, detail: name, before });
    return ok(`${name} saved.`, P);
  }
  if (await one("SELECT id FROM sky_positions WHERE pos_key = ?", [key])) return fail("That key is already used.");
  const r = await exec(
    "INSERT INTO sky_positions (pos_key,name,rank_level,parent_id,description,default_role_id,requires_2fa,can_approve,can_take_over,can_break_glass,is_active,desk_sections,sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [key, name, rank, parent, field(fd, "description").slice(0, 300) || null, role, flags[0], flags[1], flags[2], flags[3], flags[4], sections || "queue,score,notices", rank * 10],
  );
  await audit({ action: "position.create", module: "positions", targetType: "position", targetId: r.insertId, detail: `${name} (rank ${rank}) by #${uid}` });
  return ok(`${name} added to the ladder.`, P);
}

export async function deletePosition(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("positions", "delete");
  const id = int(fd, "id");
  const p = await one<{ name: string; is_system: number; n: number }>("SELECT name, is_system, (SELECT COUNT(*) FROM sky_staff_org o WHERE o.position_id = sky_positions.id) AS n FROM sky_positions WHERE id = ?", [id]);
  if (!p) return fail("Position not found.");
  if (p.is_system) return fail("Built-in positions can be switched off but not deleted.");
  if (p.n) return fail(`${p.n} people are in this position — move them first.`);
  await exec("DELETE FROM sky_positions WHERE id = ?", [id]);
  await exec("UPDATE sky_positions SET parent_id = NULL WHERE parent_id = ?", [id]);
  await audit({ action: "position.delete", module: "positions", targetType: "position", targetId: id, detail: p.name });
  return ok(`${p.name} removed.`, P);
}

/* ── Staff types ───────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function saveStaffType(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("positions", "edit");
  const id = int(fd, "id");
  const name = field(fd, "name").slice(0, 80);
  const key = field(fd, "type_key").toLowerCase();
  if (name.length < 2) return fail("Give the type a name.");
  if (!id && !KEY.test(key)) return fail("Key: lowercase letters, numbers and _.");
  const queues = csvList(fd.getAll("queues").map(String).join(",")).filter((q) => ["chats", "requests", "loans", "documents", "leads", "verification", "gst"].includes(q)).join(",");
  const contact = field(fd, "contact_role_key") || null;
  if (contact && !(await one("SELECT role_key FROM sky_staff_roles WHERE role_key = ?", [contact]))) return fail("That contact role doesn't exist.");
  const pct = Math.max(0, Math.min(25, num(fd, "commission_pct")));
  const vals = [name, field(fd, "description").slice(0, 300) || null, int(fd, "default_role_id") || null, contact, queues, field(fd, "skills").slice(0, 250) || null, field(fd, "hours_note").slice(0, 200) || null, pct, field(fd, "is_active") === "off" ? 0 : 1];
  if (id) {
    await exec("UPDATE sky_staff_types SET name=?, description=?, default_role_id=?, contact_role_key=?, queues=?, skills=?, hours_note=?, commission_pct=?, is_active=? WHERE id=?", [...vals, id]);
    await audit({ action: "stafftype.update", module: "positions", targetType: "staff_type", targetId: id, detail: name });
    return ok(`${name} saved.`, P);
  }
  if (await one("SELECT id FROM sky_staff_types WHERE type_key = ?", [key])) return fail("That key is already used.");
  const r = await exec("INSERT INTO sky_staff_types (name,description,default_role_id,contact_role_key,queues,skills,hours_note,commission_pct,is_active,type_key) VALUES (?,?,?,?,?,?,?,?,?,?)", [...vals, key]);
  await audit({ action: "stafftype.create", module: "positions", targetType: "staff_type", targetId: r.insertId, detail: name });
  return ok(`${name} created. Give it working hours in Login hours.`, P);
}

export async function deleteStaffType(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("positions", "delete");
  const id = int(fd, "id");
  const t = await one<{ name: string; is_system: number; n: number }>("SELECT name, is_system, (SELECT COUNT(*) FROM sky_staff_org o WHERE o.type_id = sky_staff_types.id) AS n FROM sky_staff_types WHERE id = ?", [id]);
  if (!t) return fail("Type not found.");
  if (t.is_system) return fail("Built-in types can be switched off but not deleted.");
  if (t.n) return fail(`${t.n} people have this type — change them first.`);
  await exec("DELETE FROM sky_staff_types WHERE id = ?", [id]);
  await exec("DELETE FROM sky_staff_hours WHERE scope = 'type' AND scope_id = ?", [id]);
  await audit({ action: "stafftype.delete", module: "positions", targetType: "staff_type", targetId: id, detail: t.name });
  return ok(`${t.name} removed.`, P);
}

/* ── Putting people in the org ─────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Make the contact registry (customers → role → staff) know that this person does this kind of work. */
async function syncContactRole(userId: number, roleKey: string | null) {
  if (!roleKey) return;
  await exec(
    "INSERT INTO staff_role_assignments (staff_id, role_key, is_active, max_open) SELECT ?, ?, 1, 5 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM staff_role_assignments WHERE staff_id = ? AND role_key = ?)",
    [userId, roleKey, userId, roleKey],
  ).catch(() => undefined);
}

export async function assignStaffOrg(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("positions", "edit");
  const target = int(fd, "user_id");
  const cur = g.org.nodes.get(target);
  if (!cur) return fail("Choose a staff member.");
  const position = int(fd, "position_id") || null;
  const type = int(fd, "type_id") || null;
  const office = int(fd, "office_id") || null;
  const boss = int(fd, "reports_to") || null;
  if (boss === target) return fail("Nobody reports to themselves.");
  if (boss && g.org.chainUp(boss).includes(target)) return fail("That would make a loop — your reports cannot be your superior.");
  const newPos = position ? await one<{ rank_level: number; name: string }>("SELECT rank_level, name FROM sky_positions WHERE id = ?", [position]) : null;
  const positionChanged = (cur.positionId ?? null) !== position;
  if (target === g.uid && positionChanged) return fail("You can't change your own position. Ask someone above you.");
  if (!g.isOwner) {
    const why = mayManage(g, target);
    if (why) return fail(why);
    if (positionChanged && newPos && g.me && newPos.rank_level <= g.me.rank) return fail("You can only put people in positions below your own. For a promotion that high, ask an Owner.");
  }
  await exec(
    `INSERT INTO sky_staff_org (user_id, position_id, type_id, office_id, reports_to, employee_code, joined_on, probation_until, skills, languages, updated_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE position_id = VALUES(position_id), type_id = VALUES(type_id), office_id = VALUES(office_id), reports_to = VALUES(reports_to), employee_code = VALUES(employee_code),
       joined_on = VALUES(joined_on), probation_until = VALUES(probation_until), skills = VALUES(skills), languages = VALUES(languages), updated_by = VALUES(updated_by)`,
    [target, position, type, office, boss, field(fd, "employee_code").slice(0, 30) || null, dateOr(field(fd, "joined_on")), dateOr(field(fd, "probation_until")), field(fd, "skills").slice(0, 250) || null, field(fd, "languages").slice(0, 120) || null, g.uid],
  );
  if (type) {
    const t = await one<{ contact_role_key: string | null }>("SELECT contact_role_key FROM sky_staff_types WHERE id = ?", [type]);
    await syncContactRole(target, t?.contact_role_key ?? null);
  }
  await audit({ action: "staff.org_update", module: "positions", targetType: "staff", targetId: target, detail: `${cur.name}: position ${newPos?.name ?? "none"}`, before: { position: cur.positionName, type: cur.typeName, office: cur.officeId, boss: cur.reportsTo }, after: { position, type, office, boss } });
  if (positionChanged && newPos) await notify({ to: { role: "admin", id: target }, topic: "account", title: "Your position was updated", body: `You are now ${newPos.name}.`, link: "/admin/desk" }).catch(() => undefined);
  return ok(`${cur.name} updated.`, P);
}

/* ── Changes that need a higher approver (promotion, demotion, suspension, move) ───────────────────────────────────────────────── */
export async function requestChange(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const target = int(fd, "user_id");
  const action = field(fd, "action");
  if (!["promote", "demote", "suspend", "reinstate", "move"].includes(action)) return fail("Choose what you are asking for.");
  const reason = field(fd, "reason").slice(0, 600);
  if (reason.length < 10) return fail("Say why (a sentence is enough) — the approver will read it.");
  const why = mayManage(g, target);
  if (why) return fail(why);
  const toPos = int(fd, "to_position_id") || null;
  if ((action === "promote" || action === "demote") && !toPos) return fail("Pick the position they would move to.");
  if (await one("SELECT id FROM sky_staff_changes WHERE staff_id = ? AND status = 'pending'", [target])) return fail("There is already a pending request for this person.");
  const r = await exec("INSERT INTO sky_staff_changes (staff_id, action, to_position_id, reason, requested_by) VALUES (?,?,?,?,?)", [target, action, toPos, reason, g.uid]);
  const approver = g.org.superior(g.uid);
  await audit({ action: "staff.change_requested", module: "positions", targetType: "staff", targetId: target, detail: `${action}: ${reason.slice(0, 120)}` });
  if (approver) await notify({ to: { role: "admin", id: approver }, topic: "account", title: "A staff change needs your approval", body: `${g.name} asks to ${action} ${g.org.nodes.get(target)?.name}.`, link: "/admin/desk#approvals" }).catch(() => undefined);
  void emitEvent("staff.change_requested", { changeId: r.insertId, staffId: target, action }, { role: "admin", id: g.uid });
  return ok("Sent for approval to someone above you.", "/admin/desk");
}

export async function decideChange(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const id = int(fd, "id");
  const approve = field(fd, "decision") === "approve";
  const c = await one<{ id: number; staff_id: number; action: string; to_position_id: number | null; requested_by: number; status: string; reason: string }>("SELECT * FROM sky_staff_changes WHERE id = ?", [id]);
  if (!c || c.status !== "pending") return fail("That request was already handled.");
  const node = g.org.nodes.get(g.uid);
  // the approver must outrank whoever asked (so a team lead can never approve their own request) and the person it is about
  if (!g.isOwner) {
    if (!node?.canApprove) return fail("Your position can't approve changes.");
    if (!g.org.isAbove(g.uid, c.requested_by)) return fail("Only someone above the person who asked can decide this.");
    if (!g.org.isAbove(g.uid, c.staff_id)) return fail("You must be above the person this is about.");
  } else if (c.staff_id === g.uid) return fail("You can't decide a request about yourself.");
  const note = field(fd, "note").slice(0, 400) || null;
  await exec("UPDATE sky_staff_changes SET status = ?, decided_by = ?, decided_at = NOW(), decision_note = ? WHERE id = ?", [approve ? "approved" : "rejected", g.uid, note, id]);
  if (approve) {
    if (c.action === "promote" || c.action === "demote" || c.action === "move") {
      if (c.to_position_id) await exec("INSERT INTO sky_staff_org (user_id, position_id, updated_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE position_id = VALUES(position_id), updated_by = VALUES(updated_by)", [c.staff_id, c.to_position_id, g.uid]);
    } else if (c.action === "suspend") {
      await exec("UPDATE sky_staff_profiles SET status = 'suspended', suspended_reason = ?, suspended_at = NOW() WHERE user_id = ? AND is_owner = 0", [c.reason.slice(0, 250), c.staff_id]);
      await revokeStaffSessions(c.staff_id, g.uid, "Suspended after approval");
    } else if (c.action === "reinstate") {
      await exec("UPDATE sky_staff_profiles SET status = 'active', suspended_reason = NULL, suspended_at = NULL WHERE user_id = ? AND status = 'suspended'", [c.staff_id]);
    }
  }
  await audit({ action: `staff.change_${approve ? "approved" : "rejected"}`, module: "positions", targetType: "staff", targetId: c.staff_id, detail: `${c.action} — ${note ?? c.reason.slice(0, 100)}` });
  await notify({ to: { role: "admin", id: c.requested_by }, topic: "account", title: `Your request was ${approve ? "approved" : "declined"}`, body: `${await staffName(c.staff_id)}: ${c.action}${note ? ` — ${note}` : ""}`, link: "/admin/desk" }).catch(() => undefined);
  return ok(approve ? "Approved and applied." : "Declined.", "/admin/desk");
}

/* ── Warnings, probation, improvement plans ────────────────────────────────────────────────────────────────────────────────────── */
export async function raiseWarning(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const target = int(fd, "user_id");
  const kind = ["warning", "probation", "pip"].includes(field(fd, "kind")) ? field(fd, "kind") : "warning";
  const reason = field(fd, "reason").slice(0, 600);
  if (reason.length < 10) return fail("Say what the concern is.");
  const why = mayManage(g, target);
  if (why) return fail(why);
  const due = dateOr(field(fd, "due_date"));
  if (kind === "pip" && !due) return fail("An improvement plan needs a review date.");
  const r = await exec("INSERT INTO sky_staff_warnings (staff_id, kind, reason, plan, due_date, raised_by, source) VALUES (?,?,?,?,?,?, 'manual')", [target, kind, reason, field(fd, "plan").slice(0, 1000) || null, due, g.uid]);
  if (kind === "probation") await exec("UPDATE sky_staff_org SET probation_until = COALESCE(?, DATE_ADD(CURDATE(), INTERVAL 30 DAY)) WHERE user_id = ?", [due, target]);
  await audit({ action: `staff.${kind}`, module: "positions", targetType: "staff", targetId: target, detail: reason.slice(0, 200) });
  await notify({ to: { role: "admin", id: target }, topic: "account", title: kind === "pip" ? "An improvement plan was opened" : kind === "probation" ? "You were put on probation" : "You received a warning", body: reason.slice(0, 200), link: "/admin/desk" }).catch(() => undefined);
  return ok(`${kind === "pip" ? "Improvement plan" : kind === "probation" ? "Probation" : "Warning"} recorded (#${r.insertId}).`, "/admin/desk");
}

export async function resolveWarning(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const id = int(fd, "id");
  const w = await one<{ staff_id: number; status: string }>("SELECT staff_id, status FROM sky_staff_warnings WHERE id = ?", [id]);
  if (!w || w.status !== "open") return fail("Already closed.");
  const why = mayManage(g, w.staff_id);
  if (why) return fail(why);
  const status = ["met", "failed", "withdrawn"].includes(field(fd, "status")) ? field(fd, "status") : "withdrawn";
  await exec("UPDATE sky_staff_warnings SET status = ?, outcome = ?, closed_at = NOW() WHERE id = ?", [status, field(fd, "outcome").slice(0, 300) || null, id]);
  await audit({ action: "staff.warning_closed", module: "positions", targetType: "staff", targetId: w.staff_id, detail: status });
  return ok("Closed.", "/admin/desk");
}

/* ── Questions down the ladder ("ask") and the module settings ─────────────────────────────────────────────────────────────────── */
export async function askDownward(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("positions", "edit");
  const to = int(fd, "to_staff");
  const text = field(fd, "reason").slice(0, 600);
  if (text.length < 10) return fail("Write the question.");
  const why = mayManage(g, to);
  if (why) return fail(why);
  const r = await exec("INSERT INTO sky_escalations (direction, subject_type, from_staff, to_staff, reason, context) VALUES ('ask', 'other', ?, ?, ?, ?)", [g.uid, to, text, field(fd, "context").slice(0, 2000) || null]);
  await notify({ to: { role: "admin", id: to }, topic: "account", title: "You were asked a question", body: `${g.name}: ${text.slice(0, 160)}`, link: "/admin/team-chat?tab=escalations" }).catch(() => undefined);
  await audit({ action: "escalation.ask", module: "positions", targetType: "escalation", targetId: r.insertId, detail: text.slice(0, 120) });
  return ok("Question sent. They will answer from Team chat → Escalations.", P);
}

export async function saveStaffSettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("positions", "edit");
  const allowed = new Set(SETTING_KEYS);
  const changed: string[] = [];
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string" || !allowed.has(k)) continue;
    const clean = v.trim();
    if (!/^\d{1,5}$/.test(clean)) return fail(`"${k}" must be a whole number.`);
    await saveSetting(k, clean);
    changed.push(k);
  }
  await audit({ action: "staffv2.settings", module: "positions", detail: changed.join(", ") });
  return ok("Settings saved.", P);
}
