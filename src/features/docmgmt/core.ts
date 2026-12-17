import { randomInt } from "node:crypto";
import "server-only";
import { exec, one, query, transaction } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { emitEvent } from "@/features/automation/emit";
import { notify, notifyStaff } from "@/features/notifications/notify";
import { DocFileError, saveCaseFile } from "./files";
import { CLIENT_STATUS_LABEL, STATUS_LABEL, CASE_STATUSES, type CaseStatus } from "./types";

/**
 * Documentation management core — cases (one per filing/registration/return), their checklists, private versioned files, notes, reminders.
 * Everything that creates or moves a case goes through here so events, notifications and the legacy `user_registrations` mirror stay in step.
 * Docs: docs/modules/docmgmt.md
 *
 *   createCase({ typeCode:"GST", clientRole:"entrepreneur", clientId: 7 })      → { id, code }
 *   mirrorRegistration(registrationId)                                          → called by Engine apply + admin updateRegistration
 *   setCaseStatus(caseId, "review", { kind:"staff", id: 1 })
 *   assignCase(caseId, { kind:"pro", id: 12 }, actor)                           → professional partners (PR) can own a case
 */
export type Actor = { kind: "staff" | "client" | "pro" | "system"; id?: number | null };
export type Assignee = { kind: "staff" | "pro"; id: number } | null;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeCode = () => "DC-" + Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
const aid = (a: Actor) => (a.id && a.id > 0 ? a.id : null);

export async function caseEvent(caseId: number, kind: string, actor: Actor, detail: string | null) {
  await exec("INSERT INTO sky_doc_events (case_id, kind, actor_kind, actor_id, detail) VALUES (?,?,?,?,?)", [caseId, kind, actor.kind, aid(actor), detail ? detail.slice(0, 500) : null]);
}

/** The Engine panel uses `/engine/documents/cases/[code]`; other roles fall back to the account area. */
export const clientLink = (role: string, code: string) => (role === "entrepreneur" ? `/engine/documents/cases/${code}` : `/account`);

/* ── Create ─────────────────────────────────────────────────────────────────────────────────── */
export type CreateCaseInput = {
  typeCode?: string; typeId?: number; clientRole?: string; clientId: number; title?: string; registrationId?: number | null; priority?: number;
  assignee?: Assignee; actor?: Actor; fee?: number | null; quiet?: boolean; status?: CaseStatus; referenceNo?: string | null; dueAt?: Date | null;
};
export async function createCase(i: CreateCaseInput): Promise<{ ok: true; id: number; code: string } | { ok: false; error: string }> {
  const type = i.typeId
    ? await one<{ id: number; name: string; fee: number; sla_days: number; recurrence: string }>("SELECT id, name, fee, sla_days, recurrence FROM sky_doc_types WHERE id = ?", [i.typeId])
    : await one<{ id: number; name: string; fee: number; sla_days: number; recurrence: string }>("SELECT id, name, fee, sla_days, recurrence FROM sky_doc_types WHERE code = ?", [i.typeCode ?? ""]);
  if (!type) return { ok: false, error: "That kind of filing isn't set up." };
  const role = i.clientRole ?? "entrepreneur";
  if (!i.clientId) return { ok: false, error: "Pick who this is for." };
  const actor = i.actor ?? { kind: "system" as const };
  const status = i.status ?? "new";
  const due = i.dueAt ?? new Date(Date.now() + (type.sla_days + 3) * 86_400_000);
  const fee = i.fee ?? Number(type.fee);
  let code = makeCode();
  const id = await transaction(async (c) => {
    for (let n = 0; n < 5 && (await one("SELECT id FROM sky_doc_cases WHERE code = ?", [code], c)); n++) code = makeCode();
    const r = await exec(
      `INSERT INTO sky_doc_cases (code, type_id, client_role, client_id, title, status, priority, assignee_kind, assignee_id, assigned_at, due_at, fee, fee_status, registration_id, reference_no, created_by, completed_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        code, type.id, role, i.clientId, (i.title || type.name).slice(0, 160), status, Math.min(3, Math.max(1, i.priority ?? 2)), i.assignee?.kind ?? null, i.assignee?.id ?? null,
        i.assignee ? new Date() : null, due, fee, fee > 0 ? "pending" : "none", i.registrationId ?? null, i.referenceNo ?? null, actor.kind === "staff" ? aid(actor) : null, status === "done" ? new Date() : null,
      ],
      c,
    );
    const caseId = r.insertId;
    await exec(
      `INSERT INTO sky_doc_case_items (case_id, checklist_id, label, help, required, kind, status, sort_order)
       SELECT ?, id, label, help, required, kind, IF(? = 'done' AND kind = 'upload', 'accepted', 'pending'), sort_order FROM sky_doc_checklist WHERE type_id = ? ORDER BY sort_order, id`,
      [caseId, status, type.id],
      c,
    );
    return caseId;
  });
  await caseEvent(id, "created", actor, `${type.name} started`);
  if (i.assignee) await caseEvent(id, "assign", actor, `Assigned to ${i.assignee.kind} #${i.assignee.id}`);
  if (!i.quiet) {
    if (role === "entrepreneur" || role === "customer") {
      await notify({ to: { role, id: i.clientId }, topic: "documents", title: `${type.name}: we've started`, body: "Open your checklist to see which papers we need from you.", link: clientLink(role, code), dedupe: `doc-case:${id}`, once: true, kind: "document" });
    }
    if (i.assignee?.kind === "staff") await notify({ to: { role: "admin", id: i.assignee.id }, topic: "documents", title: `New case ${code}`, body: type.name, link: `/admin/documents/cases/${id}`, dedupe: `doc-assign:${id}`, kind: "document" });
    else if (!i.assignee) await notifyStaff({ topic: "documents", title: `New documentation case ${code}`, body: `${type.name} — nobody owns it yet.`, link: `/admin/documents/cases/${id}`, dedupe: `doc-new:${id}`, kind: "document" });
  }
  await emitEvent("document.case_created", { caseId: id, code, type: type.name, userRole: role, userId: i.clientId, registrationId: i.registrationId ?? null }, actor.kind === "client" ? { role, id: i.clientId } : null);
  return { ok: true, id, code };
}

/* ── Registration mirror (legacy `user_registrations` ⇄ cases) ──────────────────────────────── */
const CASE_FOR_REG: Record<string, CaseStatus> = { pending: "new", approved: "filing", completed: "done", rejected: "on_hold" };

/** Make sure a filing in `user_registrations` has a case, and that the case follows the filing's status. Safe to call any time. */
export async function mirrorRegistration(registrationId: number, actor: Actor = { kind: "system" }): Promise<number | null> {
  try {
    const reg = await one<{ id: number; user_id: number; status: string; registration_number: string | null; code: string; name: string; price: number; approved_at: string | null }>(
      `SELECT r.id, r.user_id, r.status, r.registration_number, t.code, t.name, t.price, r.approved_at
       FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id WHERE r.id = ?`,
      [registrationId],
    );
    if (!reg) return null;
    const existing = await one<{ id: number; status: string }>("SELECT id, status FROM sky_doc_cases WHERE registration_id = ?", [registrationId]);
    const want = CASE_FOR_REG[reg.status] ?? "new";
    if (!existing) {
      const type = await one<{ id: number }>("SELECT id FROM sky_doc_types WHERE registration_code = ? AND is_active = 1", [reg.code]);
      if (!type) return null;
      const made = await createCase({ typeId: type.id, clientId: reg.user_id, registrationId, referenceNo: reg.registration_number, status: want, fee: Number(reg.price) || 0, quiet: true, actor });
      return made.ok ? made.id : null;
    }
    // follow the filing: only move a case forward/aside, never drag an open case back from review work staff are doing
    if (reg.status !== "pending" && existing.status !== want && !["done", "cancelled"].includes(existing.status)) await setCaseStatus(existing.id, want, actor, { fromMirror: true });
    if (reg.status === "pending" && ["on_hold", "done"].includes(existing.status)) await setCaseStatus(existing.id, "review", actor, { fromMirror: true });
    if (reg.registration_number) await exec("UPDATE sky_doc_cases SET reference_no = COALESCE(NULLIF(reference_no,''), ?) WHERE id = ?", [reg.registration_number, existing.id]);
    return existing.id;
  } catch (e) {
    console.error("[docmgmt] mirrorRegistration", e);
    return null;
  }
}

let lastSync = 0;
/** Lazy bulk sync so filings that pre-date this module (or came from the PHP side) show up as cases. Throttled. */
export async function syncRegistrations(force = false): Promise<number> {
  if (!force && Date.now() - lastSync < 45_000) return 0;
  lastSync = Date.now();
  const rows = await query<{ id: number }>(
    `SELECT r.id FROM user_registrations r
     JOIN registration_types t ON t.id = r.registration_type_id
     JOIN sky_doc_types d ON d.registration_code = t.code AND d.is_active = 1
     LEFT JOIN sky_doc_cases c ON c.registration_id = r.id
     WHERE c.id IS NULL ORDER BY r.id LIMIT 200`,
  );
  for (const r of rows) await mirrorRegistration(r.id);
  return rows.length;
}

/* ── Status ─────────────────────────────────────────────────────────────────────────────────── */
function nextPeriod(from: Date, rec: string): Date | null {
  const d = new Date(from);
  if (rec === "monthly") d.setMonth(d.getMonth() + 1);
  else if (rec === "quarterly") d.setMonth(d.getMonth() + 3);
  else if (rec === "yearly") d.setFullYear(d.getFullYear() + 1);
  else return null;
  return d;
}

export async function setCaseStatus(caseId: number, status: CaseStatus, actor: Actor, opt: { note?: string; fromMirror?: boolean; clientNote?: boolean } = {}): Promise<{ ok: boolean; error?: string }> {
  if (!CASE_STATUSES.includes(status)) return { ok: false, error: "Unknown status." };
  const c = await one<{ id: number; code: string; status: string; client_role: string; client_id: number; registration_id: number | null; reference_no: string | null; type_name: string; sla_days: number; recurrence: string; renewal_months: number | null; assignee_kind: string | null; assignee_id: number | null; renewal_due_at: string | null }>(
    `SELECT c.id, c.code, c.status, c.client_role, c.client_id, c.registration_id, c.reference_no, c.assignee_kind, c.assignee_id, c.renewal_due_at, t.name AS type_name, t.sla_days, t.recurrence, t.renewal_months
     FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.id = ?`,
    [caseId],
  );
  if (!c) return { ok: false, error: "Case not found." };
  if (c.status === status) return { ok: true };
  if (status === "done") {
    const open = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_doc_case_items WHERE case_id = ? AND required = 1 AND kind = 'upload' AND status IN ('pending','rejected')", [caseId]);
    if (open && open.n > 0 && !opt.fromMirror) return { ok: false, error: `${open.n} required paper(s) are still missing or need a fix. Mark them accepted or not needed first.` };
  }
  const due = status === "review" ? new Date(Date.now() + c.sla_days * 86_400_000) : null;
  await exec(
    `UPDATE sky_doc_cases SET status = ?, completed_at = CASE WHEN ? = 'done' THEN NOW() ELSE NULL END, due_at = COALESCE(?, due_at) WHERE id = ?`,
    [status, status, due, caseId],
  );
  // recurring filings / expiring licences: remember when the next one is due
  if (status === "done" && !c.renewal_due_at) {
    const next = c.recurrence !== "none" ? nextPeriod(new Date(), c.recurrence) : c.renewal_months ? new Date(new Date().setMonth(new Date().getMonth() + c.renewal_months)) : null;
    if (next) await exec("UPDATE sky_doc_cases SET renewal_due_at = ? WHERE id = ?", [next.toISOString().slice(0, 10), caseId]);
  }
  await caseEvent(caseId, "status", actor, `${STATUS_LABEL[c.status] ?? c.status} → ${STATUS_LABEL[status] ?? status}${opt.note ? ` — ${opt.note}` : ""}`);
  if (opt.note && opt.clientNote) await addNote(caseId, opt.note, actor, true);

  // mirror back to the legacy filing (never loops: fromMirror skips it)
  if (c.registration_id && !opt.fromMirror) {
    if (status === "done") await exec("UPDATE user_registrations SET status = 'completed', approved_at = COALESCE(approved_at, NOW()), registration_number = COALESCE(NULLIF(registration_number,''), ?) WHERE id = ? AND status IN ('pending','approved')", [c.reference_no, c.registration_id]);
    else if (status === "filing") await exec("UPDATE user_registrations SET status = 'approved', approved_at = COALESCE(approved_at, NOW()) WHERE id = ? AND status = 'pending'", [c.registration_id]);
  }

  if (!opt.fromMirror) {
    await notify({
      to: { role: c.client_role, id: c.client_id }, topic: "documents", title: `${c.type_name}: ${CLIENT_STATUS_LABEL[status] ?? status}`,
      body: opt.clientNote && opt.note ? opt.note : status === "collecting" ? "Open your checklist to see what's still needed." : status === "done" ? "Your papers are ready — you can download them from your case." : "Track every step from your documents page.",
      link: clientLink(c.client_role, c.code), dedupe: `doc-status:${caseId}:${status}`, once: true, kind: "document",
    });
  }
  await emitEvent("document.case_status", { caseId, code: c.code, from: c.status, to: status, type: c.type_name, userRole: c.client_role, userId: c.client_id }, null);
  return { ok: true };
}

/* ── Assign ─────────────────────────────────────────────────────────────────────────────────── */
export async function assignCase(caseId: number, to: Assignee, actor: Actor): Promise<{ ok: boolean; error?: string }> {
  const c = await one<{ code: string; type_name: string }>("SELECT c.code, t.name AS type_name FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.id = ?", [caseId]);
  if (!c) return { ok: false, error: "Case not found." };
  if (to) {
    const valid = to.kind === "staff" ? await one("SELECT id FROM users WHERE id = ?", [to.id]) : await one("SELECT id FROM sky_pros WHERE id = ?", [to.id]);
    if (!valid) return { ok: false, error: "That person doesn't exist." };
  }
  await exec("UPDATE sky_doc_cases SET assignee_kind = ?, assignee_id = ?, assigned_at = ? WHERE id = ?", [to?.kind ?? null, to?.id ?? null, to ? new Date() : null, caseId]);
  await caseEvent(caseId, "assign", actor, to ? `Assigned to ${to.kind} #${to.id}` : "Unassigned");
  if (to) await notify({ to: { role: to.kind === "staff" ? "admin" : "pro", id: to.id }, topic: "documents", title: `Case ${c.code} is yours`, body: c.type_name, link: to.kind === "staff" ? `/admin/documents/cases/${caseId}` : `/pro/cases`, dedupe: `doc-assign:${caseId}:${to.kind}${to.id}`, kind: "document" });
  return { ok: true };
}

/* ── Items, files, notes ────────────────────────────────────────────────────────────────────── */
export async function addNote(caseId: number, body: string, actor: Actor, clientVisible: boolean) {
  const text = body.trim().slice(0, 4000);
  if (!text) return;
  await exec("INSERT INTO sky_doc_notes (case_id, author_kind, author_id, body, client_visible) VALUES (?,?,?,?,?)", [caseId, actor.kind, aid(actor), text, clientVisible ? 1 : 0]);
  await caseEvent(caseId, "note", actor, clientVisible ? "Note shared with the client" : "Internal note");
}

/** After any item/file change: if every required paper is in, wake the team (collecting → review). */
async function afterItemChange(caseId: number, actor: Actor) {
  const c = await one<{ status: string; code: string; assignee_kind: string | null; assignee_id: number | null; type_name: string }>(
    "SELECT c.status, c.code, c.assignee_kind, c.assignee_id, t.name AS type_name FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.id = ?", [caseId]);
  if (!c) return;
  const left = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_doc_case_items WHERE case_id = ? AND required = 1 AND kind = 'upload' AND status IN ('pending','rejected')", [caseId]);
  if (c.status === "new" || c.status === "collecting") {
    if (left && left.n === 0) {
      await setCaseStatus(caseId, "review", { kind: "system" });
      const msg = { title: `Papers complete: ${c.code}`, body: `${c.type_name} — the client has sent everything. Ready for review.`, link: `/admin/documents/cases/${caseId}`, dedupe: `doc-ready:${caseId}`, kind: "document", topic: "documents" as const };
      if (c.assignee_kind === "staff" && c.assignee_id) await notify({ ...msg, to: { role: "admin", id: c.assignee_id } });
      else await notifyStaff(msg);
    } else if (c.status === "new" && actor.kind !== "client") await setCaseStatus(caseId, "collecting", actor);
  }
  await exec("UPDATE sky_doc_cases SET updated_at = NOW() WHERE id = ?", [caseId]);
}

export async function setItemStatus(itemId: number, status: string, note: string | null, actor: Actor): Promise<{ ok: boolean; error?: string; caseId?: number }> {
  if (!["pending", "uploaded", "accepted", "rejected", "na"].includes(status)) return { ok: false, error: "Unknown status." };
  const it = await one<{ id: number; case_id: number; label: string }>("SELECT id, case_id, label FROM sky_doc_case_items WHERE id = ?", [itemId]);
  if (!it) return { ok: false, error: "Item not found." };
  if (status === "rejected" && !note) return { ok: false, error: "Tell the client what to fix." };
  await exec("UPDATE sky_doc_case_items SET status = ?, note = ? WHERE id = ?", [status, status === "rejected" ? (note ?? "").slice(0, 255) : note?.slice(0, 255) || null, itemId]);
  await caseEvent(it.case_id, "review", actor, `${it.label}: ${status}${note ? ` — ${note}` : ""}`);
  if (status === "rejected") {
    const c = await one<{ client_role: string; client_id: number; code: string }>("SELECT client_role, client_id, code FROM sky_doc_cases WHERE id = ?", [it.case_id]);
    if (c) {
      await exec("UPDATE sky_doc_cases SET status = 'collecting' WHERE id = ? AND status IN ('review','new')", [it.case_id]);
      await notify({ to: { role: c.client_role, id: c.client_id }, topic: "documents", title: `Please fix: ${it.label}`, body: note ?? "", link: clientLink(c.client_role, c.code), dedupe: `doc-reject:${itemId}`, kind: "document", importance: "high" });
    }
  }
  await afterItemChange(it.case_id, actor);
  return { ok: true, caseId: it.case_id };
}

export async function addItem(caseId: number, label: string, required: boolean, kind: "upload" | "info", help?: string | null): Promise<number | null> {
  const l = label.trim().slice(0, 160);
  if (!l) return null;
  const max = await one<{ m: number | null }>("SELECT MAX(sort_order) AS m FROM sky_doc_case_items WHERE case_id = ?", [caseId]);
  const r = await exec("INSERT INTO sky_doc_case_items (case_id, label, help, required, kind, sort_order) VALUES (?,?,?,?,?,?)", [caseId, l, help?.slice(0, 255) || null, required ? 1 : 0, kind, (max?.m ?? 0) + 1]);
  return r.insertId;
}

/** A new version of a paper (client or staff). Old versions stay downloadable by staff; the client sees the current one. */
export async function uploadCaseFile(opt: { caseId: number; itemId?: number | null; file: File | null; actor: Actor; deliverable?: boolean; note?: string | null }): Promise<{ ok: boolean; error?: string; id?: number }> {
  if (!(await flag("doc_client_uploads", true)) && opt.actor.kind === "client") return { ok: false, error: "Uploads are paused for a moment. Please try again soon." };
  const c = await one<{ id: number; status: string }>("SELECT id, status FROM sky_doc_cases WHERE id = ?", [opt.caseId]);
  if (!c) return { ok: false, error: "Case not found." };
  if (opt.actor.kind === "client" && ["cancelled"].includes(c.status)) return { ok: false, error: "This case is closed." };
  let itemId: number | null = opt.itemId ?? null;
  if (itemId) {
    const it = await one<{ id: number }>("SELECT id FROM sky_doc_case_items WHERE id = ? AND case_id = ?", [itemId, opt.caseId]);
    if (!it) return { ok: false, error: "That paper isn't on this checklist." };
  }
  let saved;
  try {
    saved = await saveCaseFile(opt.file, opt.caseId);
  } catch (e) {
    return { ok: false, error: e instanceof DocFileError ? e.message : "The file couldn't be saved." };
  }
  const id = await transaction(async (conn) => {
    const v = await one<{ v: number | null }>("SELECT MAX(version) AS v FROM sky_doc_files WHERE case_id = ? AND item_id <=> ? AND deliverable = ?", [opt.caseId, itemId, opt.deliverable ? 1 : 0], conn);
    await exec("UPDATE sky_doc_files SET is_current = 0 WHERE case_id = ? AND item_id <=> ? AND deliverable = ?", [opt.caseId, itemId, opt.deliverable ? 1 : 0], conn);
    const r = await exec(
      `INSERT INTO sky_doc_files (case_id, item_id, version, original_name, stored_path, mime, size_bytes, sha256, uploader_kind, uploader_id, deliverable, note)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [opt.caseId, itemId, (v?.v ?? 0) + 1, saved.name, saved.stored, saved.mime, saved.size, saved.sha256, opt.actor.kind === "system" ? "staff" : opt.actor.kind, aid(opt.actor), opt.deliverable ? 1 : 0, opt.note?.slice(0, 255) || null],
      conn,
    );
    if (itemId && !opt.deliverable) await exec("UPDATE sky_doc_case_items SET status = ?, note = NULL WHERE id = ?", [opt.actor.kind === "client" ? "uploaded" : "accepted", itemId], conn);
    if (opt.actor.kind === "client") await exec("UPDATE sky_doc_cases SET last_client_at = NOW() WHERE id = ?", [opt.caseId], conn);
    return r.insertId;
  });
  await caseEvent(opt.caseId, "upload", opt.actor, `${opt.deliverable ? "Delivered" : "Uploaded"} ${saved.name}`);
  if (opt.deliverable) {
    const cc = await one<{ client_role: string; client_id: number; code: string; type_name: string }>("SELECT c.client_role, c.client_id, c.code, t.name AS type_name FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id WHERE c.id = ?", [opt.caseId]);
    if (cc) await notify({ to: { role: cc.client_role, id: cc.client_id }, topic: "documents", title: `${cc.type_name}: your document is ready`, body: saved.name, link: clientLink(cc.client_role, cc.code), dedupe: `doc-deliver:${id}`, kind: "document" });
  } else await afterItemChange(opt.caseId, opt.actor);
  return { ok: true, id };
}

/* ── Reminders & sweep ──────────────────────────────────────────────────────────────────────── */
export async function addReminder(caseId: number | null, who: { role: string; id: number }, kind: string, at: Date, message: string, by: number | null) {
  const r = await exec("INSERT INTO sky_doc_reminders (case_id, client_role, client_id, kind, remind_at, message, created_by) VALUES (?,?,?,?,?,?,?)", [caseId, who.role, who.id, kind, at, message.slice(0, 300), by]);
  return r.insertId;
}

/** Hourly: send due reminders, queue renewal reminders, spawn the next recurring case, nudge clients who are sitting on missing papers, flag overdue cases. */
export async function runDocSweep(): Promise<string> {
  if (!(await flag("doc_cases", true))) return "documentation cases switched off";
  const synced = await syncRegistrations(true);
  let reminded = 0, queued = 0, spawned = 0, nudged = 0, overdue = 0;

  // 1. renewals → reminder rows (once per case/date)
  const renewals = await query<{ id: number; code: string; client_role: string; client_id: number; renewal_due_at: string; name: string; remind_days_before: number; type_id: number; recurrence: string; title: string }>(
    `SELECT c.id, c.code, c.client_role, c.client_id, c.renewal_due_at, c.title, t.name, t.remind_days_before, t.id AS type_id, t.recurrence
     FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id
     WHERE c.status = 'done' AND c.renewal_due_at IS NOT NULL AND c.renewal_due_at <= CURDATE() + INTERVAL t.remind_days_before DAY AND c.renewal_due_at >= CURDATE() - INTERVAL 60 DAY LIMIT 300`,
  );
  for (const r of renewals) {
    const has = await one("SELECT id FROM sky_doc_reminders WHERE case_id = ? AND kind IN ('renewal','due') AND message LIKE ?", [r.id, `%${String(r.renewal_due_at).slice(0, 10)}%`]);
    if (!has) {
      const d = String(r.renewal_due_at).slice(0, 10);
      await addReminder(r.id, { role: r.client_role, id: r.client_id }, "renewal", new Date(), `${r.name} is due again on ${d}. Start it from your documents page and we'll take it from there.`, null);
      await caseEvent(r.id, "renewal", { kind: "system" }, `Renewal reminder queued for ${d}`);
      queued++;
    }
    // recurring filings: open the next case once, when the period is within the reminder window
    if (r.recurrence !== "none") {
      const done = await one("SELECT id FROM sky_doc_events WHERE case_id = ? AND kind = 'renewal' AND detail LIKE 'Next case opened%'", [r.id]);
      if (!done) {
        const made = await createCase({ typeId: r.type_id, clientRole: r.client_role, clientId: r.client_id, title: r.title.replace(/\s*\(\d{4}-\d{2}-\d{2}\)$/, "") + ` (${String(r.renewal_due_at).slice(0, 10)})`, actor: { kind: "system" } });
        if (made.ok) { await caseEvent(r.id, "renewal", { kind: "system" }, `Next case opened: ${made.code}`); spawned++; }
      }
    }
  }

  // 2. due reminders → notifications
  const due = await query<{ id: number; case_id: number | null; client_role: string; client_id: number; message: string; code: string | null }>(
    `SELECT r.id, r.case_id, r.client_role, r.client_id, r.message, c.code FROM sky_doc_reminders r LEFT JOIN sky_doc_cases c ON c.id = r.case_id
     WHERE r.sent_at IS NULL AND r.remind_at <= NOW() ORDER BY r.remind_at LIMIT 200`,
  );
  for (const r of due) {
    await notify({ to: { role: r.client_role, id: r.client_id }, topic: "documents", title: "A reminder about your papers", body: r.message, link: r.code ? clientLink(r.client_role, r.code) : "/engine/documents", dedupe: `doc-rem:${r.id}`, once: true, kind: "document" });
    await exec("UPDATE sky_doc_reminders SET sent_at = NOW() WHERE id = ?", [r.id]);
    reminded++;
  }

  // 3. clients sitting on missing papers for 5+ days: one gentle nudge a week
  const waiting = await query<{ id: number; code: string; client_role: string; client_id: number; name: string; n: number }>(
    `SELECT c.id, c.code, c.client_role, c.client_id, t.name, (SELECT COUNT(*) FROM sky_doc_case_items i WHERE i.case_id = c.id AND i.required = 1 AND i.kind = 'upload' AND i.status IN ('pending','rejected')) AS n
     FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id
     WHERE c.status IN ('new','collecting') AND c.created_at < NOW() - INTERVAL 5 DAY AND COALESCE(c.last_client_at, c.created_at) < NOW() - INTERVAL 5 DAY HAVING n > 0 LIMIT 200`,
  );
  const wk = Math.floor(Date.now() / (7 * 86_400_000));
  for (const w of waiting) {
    await notify({ to: { role: w.client_role, id: w.client_id }, topic: "documents", title: `${w.name}: ${w.n} paper${w.n > 1 ? "s" : ""} still needed`, body: "Send them when you can and we'll carry on the same day.", link: clientLink(w.client_role, w.code), dedupe: `doc-nudge:${w.id}:${wk}`, once: true, kind: "document" });
    nudged++;
  }

  // 4. overdue open cases → staff
  const late = await query<{ id: number; code: string; assignee_kind: string | null; assignee_id: number | null; name: string }>(
    `SELECT c.id, c.code, c.assignee_kind, c.assignee_id, t.name FROM sky_doc_cases c JOIN sky_doc_types t ON t.id = c.type_id
     WHERE c.status IN ('review','filing') AND c.due_at IS NOT NULL AND c.due_at < NOW() LIMIT 100`,
  );
  for (const l of late) {
    const m = { topic: "documents" as const, title: `Overdue: ${l.code}`, body: `${l.name} has passed its target date.`, link: `/admin/documents/cases/${l.id}`, dedupe: `doc-late:${l.id}`, once: true, importance: "high" as const, kind: "document" };
    if (l.assignee_kind === "staff" && l.assignee_id) await notify({ ...m, to: { role: "admin", id: l.assignee_id } });
    else await notifyStaff(m);
    overdue++;
  }
  return `docs: ${synced} filings mirrored, ${reminded} reminders sent, ${queued} renewals queued, ${spawned} recurring cases opened, ${nudged} nudges, ${overdue} overdue`;
}

/* ── Templates ──────────────────────────────────────────────────────────────────────────────── */
export function renderTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, k: string) => vars[k.toLowerCase()] ?? "");
}
