"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { field } from "@/lib/utils";
import { addItem, addNote, addReminder, assignCase, caseEvent, createCase, runDocSweep, setCaseStatus, setItemStatus, syncRegistrations, uploadCaseFile } from "./core";
import { removeCaseFile } from "./files";
import { CASE_STATUSES, CATEGORIES, RECURRENCES, type CaseStatus } from "./types";

const MODULE = "documents";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (m: string, id?: number) => {
  revalidatePath("/admin/documents", "layout");
  if (id) revalidatePath(`/admin/documents/cases/${id}`);
  return res(true, m);
};
const num = (fd: FormData, k: string) => Number(field(fd, k)) || 0;
const log = (action: string, id: number | string | null, detail: string, extra: { before?: unknown; after?: unknown } = {}) => audit({ action, module: MODULE, targetType: "doc_case", targetId: id, detail, ...extra });
const staff = (uid: number) => ({ kind: "staff" as const, id: uid });
const assigneeOf = (v: string) => {
  if (!v || v === "none") return null;
  const [k, id] = v.split(":");
  return (k === "staff" || k === "pro") && Number(id) ? { kind: k as "staff" | "pro", id: Number(id) } : undefined;
};

/* ── Cases ────────────────────────────────────────────────────────────────────────────────── */
export async function createCaseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const role = field(fd, "client_role") === "customer" ? "customer" : "entrepreneur";
  const clientId = num(fd, "client_id");
  if (!clientId) return res(false, "Enter who this is for (their ID number).");
  const exists = role === "entrepreneur" ? await one("SELECT id FROM eb_vendor_list WHERE id = ?", [clientId]) : await one("SELECT id FROM client_list WHERE id = ?", [clientId]);
  if (!exists) return res(false, "No such person. Check the ID.");
  const a = assigneeOf(field(fd, "assignee"));
  if (a === undefined) return res(false, "Pick who looks after it.");
  const r = await createCase({ typeCode: field(fd, "type"), clientRole: role, clientId, title: field(fd, "title") || undefined, priority: num(fd, "priority") || 2, assignee: a, actor: staff(s.uid) });
  if (!r.ok) return res(false, r.error);
  await log("doc_case.create", r.id, `Opened ${r.code} for ${role} #${clientId}`);
  return done(`Case ${r.code} opened`, r.id);
}

export async function setCaseStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const status = field(fd, "status") as CaseStatus;
  const before = await one<{ status: string }>("SELECT status FROM sky_doc_cases WHERE id = ?", [id]);
  const note = field(fd, "note");
  const r = await setCaseStatus(id, status, staff(s.uid), { note: note || undefined, clientNote: fd.get("share") === "1" });
  if (!r.ok) return res(false, r.error ?? "Couldn't change the status.");
  await log("doc_case.status", id, `${before?.status} → ${status}`, { before, after: { status } });
  return done("Status updated. The client has been told.", id);
}

export async function assignCaseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const a = assigneeOf(field(fd, "assignee"));
  if (a === undefined) return res(false, "Pick who looks after it.");
  const r = await assignCase(id, a, staff(s.uid));
  if (!r.ok) return res(false, r.error ?? "Couldn't assign.");
  await log("doc_case.assign", id, a ? `Assigned to ${a.kind} #${a.id}` : "Unassigned");
  return done(a ? "Assigned." : "Now unassigned.", id);
}

export async function updateCaseAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const before = await one<Record<string, unknown>>("SELECT priority, due_at, fee, fee_status, reference_no, renewal_due_at, esign_required, esign_status, title FROM sky_doc_cases WHERE id = ?", [id]);
  if (!before) return res(false, "Case not found.");
  const fee = Math.max(0, Number(field(fd, "fee")) || 0);
  const feeStatus = ["none", "pending", "paid", "waived"].includes(field(fd, "fee_status")) ? field(fd, "fee_status") : "none";
  const esignStatus = ["not_required", "not_sent", "sent", "signed", "declined"].includes(field(fd, "esign_status")) ? field(fd, "esign_status") : "not_required";
  const dateOrNull = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(field(fd, k)) ? field(fd, k) : null);
  await exec(
    `UPDATE sky_doc_cases SET title = COALESCE(NULLIF(?, ''), title), priority = ?, due_at = ?, fee = ?, fee_status = ?, reference_no = ?, renewal_due_at = ?, esign_required = ?, esign_status = ?,
       esign_signed_at = CASE WHEN ? = 'signed' THEN COALESCE(esign_signed_at, NOW()) ELSE NULL END WHERE id = ?`,
    [field(fd, "title").slice(0, 160), Math.min(3, Math.max(1, num(fd, "priority") || 2)), dateOrNull("due_at"), fee, feeStatus, field(fd, "reference_no").slice(0, 100) || null, dateOrNull("renewal_due_at"), esignStatus === "not_required" ? 0 : 1, esignStatus, esignStatus, id],
  );
  const reg = field(fd, "reference_no");
  if (reg) await exec("UPDATE user_registrations r JOIN sky_doc_cases c ON c.registration_id = r.id SET r.registration_number = COALESCE(NULLIF(r.registration_number,''), ?) WHERE c.id = ?", [reg.slice(0, 100), id]);
  await caseEvent(id, "status", staff(s.uid), "Details updated");
  await log("doc_case.update", id, "Details updated", { before, after: { fee, feeStatus, esignStatus, reference_no: reg || null } });
  return done("Saved.", id);
}

export async function bulkCasesAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const ids = fd.getAll("ids").map((v) => Number(v)).filter((n) => n > 0).slice(0, 200);
  if (!ids.length) return res(false, "Tick at least one case.");
  const op = field(fd, "op");
  let n = 0;
  if (op === "assign") {
    const a = assigneeOf(field(fd, "assignee"));
    if (a === undefined) return res(false, "Pick who looks after them.");
    for (const id of ids) if ((await assignCase(id, a, staff(s.uid))).ok) n++;
  } else if (op === "status") {
    const st = field(fd, "status") as CaseStatus;
    if (!CASE_STATUSES.includes(st)) return res(false, "Pick a status.");
    for (const id of ids) if ((await setCaseStatus(id, st, staff(s.uid))).ok) n++;
  } else return res(false, "Pick what to do.");
  await log("doc_case.bulk", null, `${op} on ${n}/${ids.length} case(s)`);
  return done(`Done for ${n} of ${ids.length} case(s).`);
}

/* ── Checklist, files, notes ──────────────────────────────────────────────────────────────── */
export async function itemStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const r = await setItemStatus(num(fd, "item"), field(fd, "status"), field(fd, "note") || null, staff(s.uid));
  if (!r.ok) return res(false, r.error ?? "Couldn't update.");
  await log("doc_case.item", r.caseId ?? null, `Item #${num(fd, "item")} → ${field(fd, "status")}`);
  return done("Updated.", r.caseId);
}
export async function addItemAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const itemId = await addItem(id, field(fd, "label"), fd.get("required") === "1", field(fd, "kind") === "info" ? "info" : "upload", field(fd, "help") || null);
  if (!itemId) return res(false, "Name the paper you need.");
  await caseEvent(id, "review", staff(s.uid), `Asked for: ${field(fd, "label")}`);
  await exec("UPDATE sky_doc_cases SET status = 'collecting' WHERE id = ? AND status IN ('review','new')", [id]);
  await log("doc_case.item_add", id, `Added "${field(fd, "label")}"`);
  return done("Added to the checklist.", id);
}
export async function staffUploadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const deliverable = fd.get("deliverable") === "1";
  const r = await uploadCaseFile({ caseId: id, itemId: num(fd, "item") || null, file: fd.get("file") as File | null, actor: staff(s.uid), deliverable, note: field(fd, "note") || null });
  if (!r.ok) return res(false, r.error ?? "Upload failed.");
  await log("doc_case.upload", id, deliverable ? "Delivered a finished paper" : "Uploaded a paper for the client");
  return done(deliverable ? "Delivered. The client can download it now." : "Uploaded.", id);
}
export async function deleteFileAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "delete");
  const f = await one<{ id: number; case_id: number; item_id: number | null; stored_path: string; original_name: string; deliverable: number; is_current: number }>("SELECT * FROM sky_doc_files WHERE id = ?", [num(fd, "file")]);
  if (!f) return res(false, "File not found.");
  await exec("DELETE FROM sky_doc_files WHERE id = ?", [f.id]);
  await removeCaseFile(f.stored_path);
  if (f.is_current) {
    const prev = await one<{ id: number }>("SELECT id FROM sky_doc_files WHERE case_id = ? AND item_id <=> ? AND deliverable = ? ORDER BY version DESC LIMIT 1", [f.case_id, f.item_id, f.deliverable]);
    if (prev) await exec("UPDATE sky_doc_files SET is_current = 1 WHERE id = ?", [prev.id]);
    else if (f.item_id && !f.deliverable) await exec("UPDATE sky_doc_case_items SET status = 'pending' WHERE id = ? AND status IN ('uploaded','accepted')", [f.item_id]);
  }
  await caseEvent(f.case_id, "upload", staff(s.uid), `Removed ${f.original_name}`);
  await log("doc_case.file_delete", f.case_id, `Removed ${f.original_name}`);
  return done("File removed.", f.case_id);
}
export async function addNoteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  if (!field(fd, "body")) return res(false, "Write a note first.");
  await addNote(id, field(fd, "body"), staff(s.uid), fd.get("client_visible") === "1");
  await log("doc_case.note", id, fd.get("client_visible") === "1" ? "Note shared with the client" : "Internal note");
  return done("Note saved.", id);
}
export async function addReminderAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const c = await one<{ client_role: string; client_id: number }>("SELECT client_role, client_id FROM sky_doc_cases WHERE id = ?", [id]);
  if (!c) return res(false, "Case not found.");
  const at = new Date(field(fd, "remind_at") || Date.now());
  if (Number.isNaN(at.getTime())) return res(false, "Pick a date.");
  const msg = field(fd, "message");
  if (!msg) return res(false, "Write what the reminder should say.");
  await addReminder(id, { role: c.client_role, id: c.client_id }, ["due", "expiry", "renewal", "followup", "custom"].includes(field(fd, "kind")) ? field(fd, "kind") : "custom", at, msg, s.uid);
  await caseEvent(id, "reminder", staff(s.uid), `Reminder set for ${at.toISOString().slice(0, 10)}`);
  await log("doc_case.reminder", id, `Reminder for ${at.toISOString().slice(0, 10)}`);
  return done("Reminder set.", id);
}
export async function deleteReminderAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "reminder");
  await exec("DELETE FROM sky_doc_reminders WHERE id = ? AND sent_at IS NULL", [id]);
  await log("doc_case.reminder_delete", id, "Reminder removed");
  return done("Reminder removed.");
}

/* ── Types, checklist, templates ──────────────────────────────────────────────────────────── */
export async function saveTypeAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const code = field(fd, "code").toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 30);
  const name = field(fd, "name").slice(0, 120);
  if (!name || (!id && !code)) return res(false, "Give it a short code and a name.");
  const category = (CATEGORIES as readonly string[]).includes(field(fd, "category")) ? field(fd, "category") : "other";
  const recurrence = (RECURRENCES as readonly string[]).includes(field(fd, "recurrence")) ? field(fd, "recurrence") : "none";
  const vals = [name, category, field(fd, "description").slice(0, 500) || null, Math.max(0, Number(field(fd, "fee")) || 0), Math.min(365, Math.max(1, num(fd, "sla_days") || 7)), num(fd, "renewal_months") || null, recurrence, Math.min(365, num(fd, "remind_days_before") || 30), fd.get("is_active") === "1" ? 1 : 0, num(fd, "sort_order")];
  if (id) {
    await exec("UPDATE sky_doc_types SET name=?, category=?, description=?, fee=?, sla_days=?, renewal_months=?, recurrence=?, remind_days_before=?, is_active=?, sort_order=? WHERE id=?", [...vals, id]);
    await audit({ action: "doc_type.update", module: MODULE, targetType: "doc_type", targetId: id, detail: name });
  } else {
    if (await one("SELECT id FROM sky_doc_types WHERE code = ?", [code])) return res(false, "That code is taken.");
    const r = await exec("INSERT INTO sky_doc_types (name, category, description, fee, sla_days, renewal_months, recurrence, remind_days_before, is_active, sort_order, code) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [...vals, code]);
    await audit({ action: "doc_type.create", module: MODULE, targetType: "doc_type", targetId: r.insertId, detail: `${code} · ${name}` });
  }
  return done("Saved.");
}
export async function saveChecklistItemAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const typeId = num(fd, "type_id");
  const label = field(fd, "label").slice(0, 160);
  if (!label) return res(false, "Name the paper.");
  const kind = field(fd, "kind") === "info" ? "info" : "upload";
  if (id) await exec("UPDATE sky_doc_checklist SET label=?, help=?, required=?, kind=?, sort_order=? WHERE id=?", [label, field(fd, "help").slice(0, 255) || null, fd.get("required") === "1" ? 1 : 0, kind, num(fd, "sort_order"), id]);
  else {
    if (!(await one("SELECT id FROM sky_doc_types WHERE id = ?", [typeId]))) return res(false, "Type not found.");
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 36) + "_" + Date.now().toString(36).slice(-3);
    await exec("INSERT INTO sky_doc_checklist (type_id, item_key, label, help, required, kind, sort_order) VALUES (?,?,?,?,?,?,?)", [typeId, key, label, field(fd, "help").slice(0, 255) || null, fd.get("required") === "1" ? 1 : 0, kind, num(fd, "sort_order") || 99]);
  }
  await audit({ action: "doc_type.checklist", module: MODULE, targetType: "doc_type", targetId: typeId, detail: `${id ? "Edited" : "Added"} "${label}" (applies to new cases only)` });
  return done("Saved. New cases will use it.");
}
export async function deleteChecklistItemAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  const k = await one<{ type_id: number; label: string }>("SELECT type_id, label FROM sky_doc_checklist WHERE id = ?", [id]);
  if (!k) return res(false, "Not found.");
  await exec("DELETE FROM sky_doc_checklist WHERE id = ?", [id]);
  await audit({ action: "doc_type.checklist", module: MODULE, targetType: "doc_type", targetId: k.type_id, detail: `Removed "${k.label}"` });
  return done("Removed.");
}
export async function saveTemplateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const title = field(fd, "title").slice(0, 160);
  if (!title) return res(false, "Give the template a title.");
  const slug = field(fd, "slug").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50);
  const vals = [title, field(fd, "category").slice(0, 30) || "general", field(fd, "description").slice(0, 300) || null, num(fd, "type_id") || null, String(fd.get("body") ?? "").slice(0, 60000), fd.get("is_active") === "1" ? 1 : 0, num(fd, "sort_order")];
  if (id) await exec("UPDATE sky_doc_templates SET title=?, category=?, description=?, type_id=?, body=?, is_active=?, sort_order=? WHERE id=?", [...vals, id]);
  else {
    if (await one("SELECT id FROM sky_doc_templates WHERE slug = ?", [slug])) return res(false, "A template with that name exists.");
    await exec("INSERT INTO sky_doc_templates (title, category, description, type_id, body, is_active, sort_order, slug) VALUES (?,?,?,?,?,?,?,?)", [...vals, slug]);
  }
  await audit({ action: "doc_template.save", module: MODULE, targetType: "doc_template", targetId: id || slug, detail: title });
  return done("Template saved.");
}
export async function deleteTemplateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  await exec("DELETE FROM sky_doc_templates WHERE id = ?", [id]);
  await audit({ action: "doc_template.delete", module: MODULE, targetType: "doc_template", targetId: id, detail: "Deleted" });
  return done("Template deleted.");
}

/* ── Sweep ────────────────────────────────────────────────────────────────────────────────── */
export async function runDocSweepAction(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const m = await runDocSweep();
  await audit({ action: "doc_case.sweep", module: MODULE, targetType: "doc_case", targetId: null, detail: m });
  return done(m);
}
export async function syncFilingsAction(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const n = await syncRegistrations(true);
  await audit({ action: "doc_case.sync", module: MODULE, targetType: "doc_case", targetId: null, detail: `${n} filing(s) mirrored` });
  return done(n ? `${n} filing(s) now have a case.` : "Every filing already has a case.");
}
