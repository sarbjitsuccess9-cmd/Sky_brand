"use server";

import { requirePermission } from "@/features/admin/access";
import { exec, one, query } from "@/lib/db";
import { field } from "@/lib/utils";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { actor, dateOr, dtOr, fail, int, mayManage, ok } from "./common";
import { forgetGate } from "./gate";
import { saveSetting } from "./settings";
import { DAYS, fmtMin, parseHHMM } from "./time";

const P = "/admin/staff-hours";
const SCOPES = ["default", "role", "position", "type", "staff"] as const;
const scopeOf = (fd: FormData) => {
  const scope = field(fd, "scope");
  if (!(SCOPES as readonly string[]).includes(scope)) return null;
  return { scope, id: scope === "default" ? 0 : int(fd, "scope_id") };
};

/** Replace one scope's weekly hours. Each day: "09:00-13:00, 14:00-18:00" (India time); empty = closed that day. All-empty = remove the rule (unrestricted). */
export async function saveWeeklyHours(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const sc = scopeOf(fd);
  if (!sc || (sc.scope !== "default" && !sc.id)) return fail("Choose who these hours are for.");
  if (sc.scope === "staff" && !g.isOwner) { const why = mayManage(g, sc.id); if (why) return fail(why); }
  const rows: [number, number, number][] = [];
  for (let d = 0; d < 7; d++) {
    const txt = field(fd, `day${d}`);
    if (!txt) continue;
    for (const part of txt.split(",")) {
      const m = /^\s*(\d{1,2}:\d{2})\s*[-–to]+\s*(\d{1,2}:\d{2})\s*$/i.exec(part);
      const a = m ? parseHHMM(m[1]!) : null;
      const b = m ? parseHHMM(m[2]!) : null;
      if (a === null || b === null || b <= a) return fail(`${DAYS[d]}: use 09:00-18:00 (end after start; split an overnight shift into two days).`);
      rows.push([d, a, b]);
    }
  }
  await exec("DELETE FROM sky_staff_hours WHERE scope = ? AND scope_id = ?", [sc.scope, sc.id]);
  for (const [d, a, b] of rows) await exec("INSERT INTO sky_staff_hours (scope, scope_id, weekday, start_min, end_min) VALUES (?,?,?,?,?)", [sc.scope, sc.id, d, a, b]);
  forgetGate();
  await audit({ action: "hours.save", module: "staff", targetType: "hours", targetId: `${sc.scope}:${sc.id}`, detail: rows.length ? `${rows.length} windows` : "cleared (no restriction)" });
  return ok(rows.length ? "Login hours saved." : "Cleared — no restriction from this rule.", P);
}

export async function saveHoursSwitch(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("staff", "edit");
  await saveSetting("hours_enforce", field(fd, "hours_enforce") === "on" ? "1" : "0");
  const warn = int(fd, "hours_warn_min");
  if (warn >= 1 && warn <= 60) await saveSetting("hours_warn_min", String(warn));
  forgetGate();
  await audit({ action: "hours.switch", module: "staff", detail: `enforce=${field(fd, "hours_enforce") === "on"}, warn=${warn}` });
  return ok("Saved.", P);
}

export async function addHoliday(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const d = dateOr(field(fd, "holiday_date"));
  const name = field(fd, "name").slice(0, 120);
  if (!d || name.length < 2) return fail("Pick a date and name it.");
  await exec("INSERT INTO sky_holidays (holiday_date, name, office_id, created_by) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE name = VALUES(name)", [d, name, int(fd, "office_id"), g.uid]);
  forgetGate();
  await audit({ action: "holiday.add", module: "staff", detail: `${d} ${name}` });
  return ok("Holiday added.", P);
}
export async function deleteHoliday(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("staff", "edit");
  await exec("DELETE FROM sky_holidays WHERE id = ?", [int(fd, "id")]);
  forgetGate();
  await audit({ action: "holiday.delete", module: "staff", targetId: int(fd, "id") });
  return ok("Removed.", P);
}

/** One-off pass: the person may sign in outside their hours / on a holiday until the time given. */
export async function grantPass(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const target = int(fd, "user_id");
  const why = mayManage(g, target);
  if (why) return fail(why);
  const until = dtOr(field(fd, "until_at"));
  const reason = field(fd, "reason").slice(0, 250);
  if (!until || new Date(until.replace(" ", "T")).getTime() <= Date.now()) return fail("Pick a time in the future.");
  if (reason.length < 5) return fail("Say why.");
  await exec("INSERT INTO sky_staff_hour_passes (user_id, from_at, until_at, reason, granted_by) VALUES (?, NOW(), ?, ?, ?)", [target, until, reason, g.uid]);
  forgetGate();
  await audit({ action: "hours.pass", module: "staff", targetType: "staff", targetId: target, detail: `until ${until}: ${reason}` });
  return ok("Pass granted.", P);
}
export async function revokePass(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("desk", "edit");
  await exec("UPDATE sky_staff_hour_passes SET revoked_at = NOW() WHERE id = ?", [int(fd, "id")]);
  forgetGate();
  return ok("Pass revoked.", P);
}

export async function addIpRule(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const sc = scopeOf(fd);
  const pattern = field(fd, "pattern").slice(0, 60);
  if (!sc || (sc.scope !== "default" && !sc.id)) return fail("Choose who this is for.");
  if (!/^(\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?|\d{1,3}(\.\d{1,3}){0,2}\.\*|[0-9a-f:]{3,39})$/i.test(pattern)) return fail("Use an exact IP, 1.2.3.* or 10.0.0.0/24.");
  await exec("INSERT INTO sky_staff_ip_rules (scope, scope_id, pattern, note) VALUES (?,?,?,?)", [sc.scope, sc.id, pattern, field(fd, "note").slice(0, 120) || null]);
  forgetGate();
  await audit({ action: "iprule.add", module: "staff", detail: `${sc.scope}:${sc.id} ${pattern} (by #${g.uid})` });
  return ok("Network rule added. Anyone covered by it can now only sign in from there.", P);
}
export async function deleteIpRule(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("staff", "edit");
  await exec("DELETE FROM sky_staff_ip_rules WHERE id = ?", [int(fd, "id")]);
  forgetGate();
  await audit({ action: "iprule.delete", module: "staff", targetId: int(fd, "id") });
  return ok("Removed.", P);
}

/** Roster: put a person on a specific shift for one date (replaces their weekly hours for that day). */
export async function addShift(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("staff", "edit");
  const d = dateOr(field(fd, "shift_date"));
  const a = parseHHMM(field(fd, "start"));
  const b = parseHHMM(field(fd, "end"));
  const user = int(fd, "user_id");
  if (!d || a === null || b === null || b <= a || !user) return fail("Pick a person, a date and a start/end (end after start).");
  await exec("INSERT IGNORE INTO sky_staff_shifts (user_id, shift_date, start_min, end_min, office_id, note, created_by) VALUES (?,?,?,?,?,?,?)", [user, d, a, b, int(fd, "office_id") || null, field(fd, "note").slice(0, 120) || null, g.uid]);
  forgetGate();
  await audit({ action: "roster.add", module: "staff", targetType: "staff", targetId: user, detail: `${d} ${fmtMin(a)}-${fmtMin(b)}` });
  return ok("Shift added to the roster.", P);
}
export async function deleteShift(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("staff", "edit");
  await exec("DELETE FROM sky_staff_shifts WHERE id = ?", [int(fd, "id")]);
  forgetGate();
  return ok("Removed.", P);
}

/* ── Leave ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function requestLeave(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const f = dateOr(field(fd, "from_date"));
  const t = dateOr(field(fd, "to_date")) ?? f;
  if (!f || !t || t < f) return fail("Pick the first and last day.");
  const kind = ["casual", "sick", "earned", "unpaid", "other"].includes(field(fd, "kind")) ? field(fd, "kind") : "casual";
  await exec("INSERT INTO sky_staff_leave (user_id, kind, from_date, to_date, reason) VALUES (?,?,?,?,?)", [g.uid, kind, f, t, field(fd, "reason").slice(0, 300) || null]);
  const boss = g.org.superior(g.uid);
  if (boss) {
    const { notify } = await import("@/features/notifications/notify");
    await notify({ to: { role: "admin", id: boss }, topic: "account", title: "Leave request", body: `${g.name}: ${f} to ${t}`, link: "/admin/desk#approvals" }).catch(() => undefined);
  }
  return ok("Leave requested — your superior will decide.", "/admin/desk");
}
export async function decideLeave(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const id = int(fd, "id");
  const l = await one<{ user_id: number; status: string }>("SELECT user_id, status FROM sky_staff_leave WHERE id = ?", [id]);
  if (!l || l.status !== "pending") return fail("Already decided.");
  const why = mayManage(g, l.user_id);
  if (why) return fail(why);
  const approve = field(fd, "decision") === "approve";
  await exec("UPDATE sky_staff_leave SET status = ?, approver_id = ?, decided_at = NOW() WHERE id = ?", [approve ? "approved" : "rejected", g.uid, id]);
  forgetGate();
  await audit({ action: `leave.${approve ? "approve" : "reject"}`, module: "staff", targetType: "staff", targetId: l.user_id });
  const { notify } = await import("@/features/notifications/notify");
  await notify({ to: { role: "admin", id: l.user_id }, topic: "account", title: `Leave ${approve ? "approved" : "declined"}`, link: "/admin/desk" }).catch(() => undefined);
  return ok(approve ? "Approved." : "Declined.", "/admin/desk");
}
export async function pendingLeaveFor(_uid?: number) {
  const uid = (await requirePermission("desk", "view")).uid; // a "use server" export is a public endpoint: never trust a caller-supplied id
  return query<{ id: number; user_id: number; kind: string; from_date: string; to_date: string; reason: string | null; name: string }>(
    "SELECT l.id, l.user_id, l.kind, DATE_FORMAT(l.from_date,'%Y-%m-%d') AS from_date, DATE_FORMAT(l.to_date,'%Y-%m-%d') AS to_date, l.reason, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name FROM sky_staff_leave l JOIN users u ON u.id = l.user_id WHERE l.status = 'pending' AND l.user_id <> ? ORDER BY l.id", [uid],
  );
}
