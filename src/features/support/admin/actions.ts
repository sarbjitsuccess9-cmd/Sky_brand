"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, query } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { assignRequest, claimRequest, drainRequests, logRequestEvent, setRequestStatus } from "../requests-core";
import { tx } from "../server";
import type { ActionResult } from "@/features/admin/types";
import { staffRowSql } from "@/features/admin/staff/legacy";

const guard = () => requireRole("admin");
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (msg: string) => (revalidatePath("/admin/support"), res(true, msg));
const keyRe = /^[a-z][a-z0-9_]{1,29}$/;
const csv = (s: string) => [...new Set(s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))].join(",").slice(0, 255);
const hour = z.union([z.literal(""), z.coerce.number().int().min(0).max(24)]).transform((v) => (v === "" ? null : v));

/* ── Roles ─────────────────────────────────────────────────────────────────────────── */
const Role = z.object({ role_key: z.string().regex(keyRe, "Key: lower-case letters, digits and _"), label: z.string().trim().min(2).max(80), description: z.string().trim().max(255).optional().default(""), sort_order: z.coerce.number().int().min(0).max(9999).default(0) });
export async function saveRoleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  const v = Role.safeParse(Object.fromEntries(fd));
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the role.");
  await exec(
    "INSERT INTO sky_staff_roles (role_key, label, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label), description = VALUES(description), sort_order = VALUES(sort_order), is_active = VALUES(is_active)",
    [v.data.role_key, v.data.label, v.data.description || null, v.data.sort_order, fd.get("is_active") ? 1 : 0],
  );
  return done("Role saved.");
}

const Assign = z.object({
  staff_id: z.coerce.number().int().positive(), role_key: z.string().regex(keyRe), max_open: z.coerce.number().int().min(1).max(50),
  languages: z.string().max(120).optional().default(""), states: z.string().max(255).optional().default(""), cities: z.string().max(255).optional().default(""),
  hours_start: hour, hours_end: hour,
});
export async function assignRoleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  const v = Assign.safeParse(Object.fromEntries(fd));
  if (!v.success) return res(false, "Pick a staff member and a role; chats at once must be 1–50.");
  const d = v.data;
  if (!(await one(`SELECT id FROM users WHERE id = ? AND ${staffRowSql("")}`, [d.staff_id]))) return res(false, "That staff member doesn't exist.");
  if (!(await one("SELECT role_key FROM sky_staff_roles WHERE role_key = ?", [d.role_key]))) return res(false, "That role doesn't exist.");
  const days = fd.getAll("days").map(Number).filter((n) => n >= 1 && n <= 7).join(",") || "1,2,3,4,5,6,7";
  await exec(
    `INSERT INTO staff_role_assignments (staff_id, role_key, max_open, languages, states, cities, online_ok, hours_start, hours_end, days, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE max_open = VALUES(max_open), languages = VALUES(languages), states = VALUES(states), cities = VALUES(cities), online_ok = VALUES(online_ok),
       hours_start = VALUES(hours_start), hours_end = VALUES(hours_end), days = VALUES(days), is_active = VALUES(is_active)`,
    [d.staff_id, d.role_key, d.max_open, csv(d.languages) || null, csv(d.states) || null, csv(d.cities) || null, fd.get("online_ok") ? 1 : 0, d.hours_start, d.hours_end, days, fd.get("is_active") ? 1 : 0],
  );
  await drainRequests(tx); // waiting requests may now have someone
  return done("Staff role saved.");
}
export async function removeAssignmentAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  await exec("DELETE FROM staff_role_assignments WHERE id = ?", [Number(fd.get("id"))]);
  return done("Removed. Their open requests stay with them until you reassign.");
}

/* ── Contact options ───────────────────────────────────────────────────────────────── */
const KINDS = ["chat", "voice_call", "video_call", "callback", "meeting", "request_form", "email"] as const;
const AUDIENCE = ["any", "member", "customer", "entrepreneur", "vendor", "retailer", "network", "franchise"];
const ICONS = ["Calculator", "CalendarClock", "CreditCard", "FileText", "Landmark", "LifeBuoy", "Mail", "Megaphone", "MessageCircle", "Network", "Phone", "PhoneCall", "Receipt", "Scale", "Store", "Video", "Warehouse"];
const Option = z.object({
  option_key: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/, "Key: lower-case letters, digits and _"), label: z.string().trim().min(2).max(100), blurb: z.string().trim().max(255).optional().default(""),
  kind: z.enum(KINDS), topic: z.string().trim().regex(/^[a-z0-9:_\-/.]{1,80}$/i, "Topic like documentation or platform:amazon"), roles: z.string().trim().min(2).max(255),
  audience: z.string().trim().min(1).max(160), min_plan: z.enum(["", "spark", "ignite", "ascend", "summit", "titan", "empire"]).default(""), hours_start: hour, hours_end: hour,
  sla_minutes: z.coerce.number().int().min(5).max(43200), icon: z.string().max(30).optional().default(""), contact_value: z.string().trim().max(150).optional().default(""),
  fields: z.string().trim().max(6000).optional().default(""), sort_order: z.coerce.number().int().min(0).max(9999).default(0),
});
export async function saveOptionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  const v = Option.safeParse(Object.fromEntries(fd));
  if (!v.success) return res(false, v.error.issues[0]?.message ?? "Check the option.");
  const d = v.data;
  const roles = d.roles.split(",").map((r) => r.trim()).filter(Boolean);
  const known = new Set((await query<{ role_key: string }>("SELECT role_key FROM sky_staff_roles")).map((r) => r.role_key));
  if (!roles.length || roles.some((r) => !known.has(r))) return res(false, `Unknown role. Use: ${[...known].join(", ")}`);
  const aud = d.audience.split(",").map((a) => a.trim());
  if (aud.some((a) => !AUDIENCE.includes(a))) return res(false, `Audience can be: ${AUDIENCE.join(", ")}`);
  if (d.icon && !ICONS.includes(d.icon)) return res(false, `Icon can be: ${ICONS.join(", ")}`);
  if (["request_form", "meeting", "video_call"].includes(d.kind) && !d.fields) return res(false, "Forms and meetings need a fields JSON.");
  let fields: string | null = null;
  if (d.fields) {
    try {
      const a = JSON.parse(d.fields) as { key: string; label: string; type: string; options?: string[] }[];
      if (!Array.isArray(a) || a.some((f) => !f.key || !f.label || !["text", "textarea", "select", "datetime"].includes(f.type) || (f.type === "select" && !f.options?.length))) throw new Error();
      fields = JSON.stringify(a);
    } catch {
      return res(false, 'Fields must be JSON like [{"key":"notes","label":"Notes","type":"textarea"}] (types: text, textarea, select + options, datetime).');
    }
  }
  const days = fd.getAll("days").map(Number).filter((n) => n >= 1 && n <= 7).join(",") || "1,2,3,4,5,6,7";
  await exec(
    `INSERT INTO sky_contact_options (option_key, label, blurb, kind, topic, roles, audience, min_plan, hours_start, hours_end, days, sla_minutes, icon, contact_value, fields, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), blurb = VALUES(blurb), kind = VALUES(kind), topic = VALUES(topic), roles = VALUES(roles), audience = VALUES(audience), min_plan = VALUES(min_plan),
       hours_start = VALUES(hours_start), hours_end = VALUES(hours_end), days = VALUES(days), sla_minutes = VALUES(sla_minutes), icon = VALUES(icon), contact_value = VALUES(contact_value),
       fields = VALUES(fields), sort_order = VALUES(sort_order), is_active = VALUES(is_active)`,
    [d.option_key, d.label, d.blurb || null, d.kind, d.topic, roles.join(","), aud.join(","), d.min_plan || null, d.hours_start, d.hours_end, days, d.sla_minutes, d.icon || null, d.contact_value || null, fields, d.sort_order, fd.get("is_active") ? 1 : 0],
  );
  revalidatePath("/engine/help");
  revalidatePath("/seller/help");
  revalidatePath("/support");
  return done("Contact option saved.");
}
export async function deleteOptionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await guard();
  await exec("DELETE FROM sky_contact_options WHERE option_key = ?", [String(fd.get("option_key")).slice(0, 40)]);
  return done("Option deleted (requests already filed keep their history).");
}

/* ── Requests ──────────────────────────────────────────────────────────────────────── */
export async function reassignRequestAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard();
  const id = Number(fd.get("id"));
  const to = String(fd.get("to") ?? "");
  if (to.startsWith("staff:")) {
    const r = await claimRequest(tx, id, Number(to.slice(6)), s.uid);
    return r.ok ? done("Assigned.") : res(false, r.error ?? "Couldn't assign.");
  }
  const cur = await one<{ assigned_staff: number | null; status: string }>("SELECT assigned_staff, status FROM sky_requests WHERE id = ?", [id]);
  if (!cur || ["done", "cancelled"].includes(cur.status)) return res(false, "This request is closed.");
  await exec("UPDATE sky_requests SET assigned_staff = NULL, status = 'requested', queue_since = NULL WHERE id = ?", [id]);
  await tx((db) => logRequestEvent(db, id, "reassigned", s.uid, "auto re-route"));
  const r = await assignRequest(tx, id, { exclude: cur.assigned_staff ?? undefined });
  return done(r.result === "assigned" ? "Re-routed to the best available person." : "Nobody available yet — it's queued and will be assigned automatically.");
}

const Status = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["assigned", "in_progress", "done", "cancelled"]), note: z.string().trim().max(500).optional().default("") });
export async function requestStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard();
  const v = Status.safeParse(Object.fromEntries(fd));
  if (!v.success) return res(false, "Pick a status.");
  const ok = await setRequestStatus(tx, v.data.id, v.data.status, s.uid, v.data.note || null);
  return ok ? done("Status updated.") : res(false, "This request is already closed.");
}
export async function requestNoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await guard();
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  if (!note) return res(false, "Write a note first.");
  await tx((db) => logRequestEvent(db, Number(fd.get("id")), "note", s.uid, note));
  return done("Note added.");
}
