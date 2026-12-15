"use server";

import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { parseCsvObjects } from "@/features/keywords/csv";
import { field } from "@/lib/utils";
import { assignLead, autoAssign, captureLead, cleanTag, logActivity, moveLead, rescoreLead, runLeadSweep, staffName, syncLegacyLeads } from "./core";
import { ACTIVITY_KINDS, FILTER_KEYS, type LeadFilters } from "./types";
import { activeStaffSql } from "@/features/admin/staff/legacy";

// Admin → Leads. Every action: requirePermission("leads", …) first, validate, write, audit, revalidate, return a toast message.
const MODULE = "leads";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (message: string) => {
  revalidatePath("/admin/leads", "layout");
  return res(true, message);
};
const log = (action: string, id: string | number | null, detail: string, extra: { before?: unknown; after?: unknown } = {}) => audit({ action, module: MODULE, targetType: "lead", targetId: id, detail, ...extra });
const num = (fd: FormData, k: string) => Number(field(fd, k)) || 0;
const money = (s: string) => {
  const n = Number(s.replace(/[₹,\s]/g, ""));
  return s && Number.isFinite(n) && n >= 0 ? Math.min(n, 9_999_999_999) : null;
};
const when = (s: string): string | null => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace("T", " ");
};
const mysqlDate = (s: string): Date | null => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

/* ── One lead ─────────────────────────────────────────────────────────────────────────────── */
export async function saveLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const name = field(fd, "name").slice(0, 120);
  if (name.length < 2) return res(false, "Type the person's name.");
  const email = field(fd, "email").toLowerCase().slice(0, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res(false, "That e-mail doesn't look right.");
  const phone = field(fd, "phone").slice(0, 30);
  const v = {
    interest: field(fd, "interest").slice(0, 40) || null,
    company: field(fd, "company").slice(0, 160) || null,
    city: field(fd, "city").slice(0, 80) || null,
    state: field(fd, "state").slice(0, 80) || null,
    message: field(fd, "message").slice(0, 5000) || null,
    value: money(field(fd, "value_estimate")),
    priority: [1, 2, 3].includes(num(fd, "priority")) ? num(fd, "priority") : 2,
    follow: mysqlDate(field(fd, "next_followup_at")),
  };
  if (id) {
    const before = await one<Record<string, unknown>>("SELECT name, email, phone, company, city, state, priority, value_estimate FROM sky_leads WHERE id = ?", [id]);
    if (!before) return res(false, "Lead not found.");
    await exec(
      `UPDATE sky_leads SET name = ?, email = ?, phone = ?, interest = ?, company = ?, city = ?, state = ?, message = ?, value_estimate = ?, priority = ?, next_followup_at = ?, last_activity_at = NOW() WHERE id = ?`,
      [name, email || null, phone || null, v.interest, v.company, v.city, v.state, v.message, v.value, v.priority, v.follow, id],
    );
    await rescoreLead(id);
    await log("lead.update", id, name, { before, after: { name, company: v.company, city: v.city, priority: v.priority, value_estimate: v.value } });
    return done("Lead saved");
  }
  const r = await captureLead({ source: field(fd, "source") || "manual", interest: v.interest, name, email, phone, company: v.company, city: v.city, state: v.state, message: v.message, value: v.value, assign: field(fd, "owner") === "" || field(fd, "owner") === "auto" });
  const owner = field(fd, "owner");
  if (/^\d+$/.test(owner)) await assignLead(r.id, Number(owner), s.uid, "chosen when added");
  if (v.priority !== 2 || v.follow) await exec("UPDATE sky_leads SET priority = ?, next_followup_at = ? WHERE id = ?", [v.priority, v.follow, r.id]);
  await log("lead.create", r.id, `${name} (${field(fd, "source") || "manual"})`);
  return done(r.dupOf ? `Lead added — it looks like lead #${r.dupOf}` : "Lead added");
}

export async function moveLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const stage = field(fd, "stage");
  const st = await one<{ kind: string; label: string }>("SELECT kind, label FROM sky_lead_stages WHERE stage_key = ?", [stage]);
  if (st?.kind === "lost" && !field(fd, "reason")) return res(false, "Tell us why it was lost — it helps the next lead.");
  const r = await moveLead(id, stage, s.uid, { reason: field(fd, "reason"), wonValue: money(field(fd, "won_value")) });
  if (!r.ok) return res(false, r.error ?? "Couldn't move it.");
  await log("lead.stage", id, `→ ${st?.label ?? stage}`, { after: { stage } });
  return done(`Moved to ${st?.label ?? stage}`);
}

export async function assignLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const to = field(fd, "owner");
  if (to === "auto") {
    await exec("UPDATE sky_leads SET owner_staff_id = NULL WHERE id = ?", [id]);
    const who = await autoAssign(id);
    await log("lead.assign", id, who ? `auto → ${await staffName(who)}` : "auto: no match");
    return who ? done(`Given to ${await staffName(who)}`) : res(false, "No staff member matches the assignment rules right now.");
  }
  const staff = to === "me" ? s.uid : /^\d+$/.test(to) ? Number(to) : null;
  if (staff && !(await one(`SELECT id FROM users WHERE id = ? AND ${activeStaffSql("")}`, [staff]))) return res(false, "Pick an active staff member.");
  await assignLead(id, staff, s.uid);
  await log("lead.assign", id, staff ? `→ ${await staffName(staff)}` : "unassigned");
  return done(staff ? `Assigned to ${await staffName(staff)}` : "Owner removed");
}

export async function addActivityAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const kind = field(fd, "kind");
  const body = field(fd, "body").slice(0, 1000);
  if (!ACTIVITY_KINDS.includes(kind as (typeof ACTIVITY_KINDS)[number])) return res(false, "Pick what happened.");
  if (body.length < 2) return res(false, "Write a line about it.");
  if (!(await one("SELECT id FROM sky_leads WHERE id = ?", [id]))) return res(false, "Lead not found.");
  await logActivity(id, kind, s.uid, body);
  const nextTitle = field(fd, "follow_title");
  const nextAt = mysqlDate(field(fd, "follow_at"));
  if (nextAt) {
    await exec("INSERT INTO sky_lead_tasks (lead_id, title, due_at, staff_id, created_by) VALUES (?, ?, ?, ?, ?)", [id, (nextTitle || "Follow up").slice(0, 200), nextAt, s.uid, s.uid]);
    await exec("UPDATE sky_leads SET next_followup_at = ? WHERE id = ?", [nextAt, id]);
  }
  return done(nextAt ? "Logged, and a follow-up is set" : "Logged");
}

export async function tagLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const tag = cleanTag(field(fd, "tag"));
  const op = field(fd, "op") === "remove" ? "remove" : "add";
  if (!tag) return res(false, "Type a short tag, like “wants-call”.");
  if (op === "add") await exec("INSERT IGNORE INTO sky_lead_tags (lead_id, tag) VALUES (?, ?)", [id, tag]);
  else await exec("DELETE FROM sky_lead_tags WHERE lead_id = ? AND tag = ?", [id, tag]);
  await rescoreLead(id);
  await logActivity(id, "tag", null, `${op === "add" ? "Added" : "Removed"} tag “${tag}”`);
  return done(op === "add" ? "Tag added" : "Tag removed");
}

export async function addTaskAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const title = field(fd, "title").slice(0, 200);
  const due = mysqlDate(field(fd, "due_at"));
  if (title.length < 2) return res(false, "What needs doing?");
  if (!due) return res(false, "Pick a date and time.");
  if (!(await one("SELECT id FROM sky_leads WHERE id = ?", [id]))) return res(false, "Lead not found.");
  const staff = /^\d+$/.test(field(fd, "staff")) ? Number(field(fd, "staff")) : s.uid;
  await exec("INSERT INTO sky_lead_tasks (lead_id, title, due_at, staff_id, created_by) VALUES (?, ?, ?, ?, ?)", [id, title, due, staff, s.uid]);
  await exec("UPDATE sky_leads SET next_followup_at = (SELECT MIN(due_at) FROM sky_lead_tasks WHERE lead_id = ? AND done_at IS NULL) WHERE id = ?", [id, id]);
  await logActivity(id, "task", s.uid, `Follow-up set: ${title} (${when(field(fd, "due_at"))?.slice(0, 16) ?? ""})`);
  await log("lead.task", id, title);
  return done("Follow-up added");
}

export async function toggleTaskAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const t = await one<{ lead_id: number; title: string; done_at: string | null }>("SELECT lead_id, title, done_at FROM sky_lead_tasks WHERE id = ?", [num(fd, "id")]);
  if (!t) return res(false, "Task not found.");
  await exec("UPDATE sky_lead_tasks SET done_at = ?, done_by = ? WHERE id = ?", [t.done_at ? null : new Date(), t.done_at ? null : s.uid, num(fd, "id")]);
  await exec("UPDATE sky_leads SET next_followup_at = (SELECT MIN(due_at) FROM sky_lead_tasks WHERE lead_id = ? AND done_at IS NULL) WHERE id = ?", [t.lead_id, t.lead_id]);
  await logActivity(t.lead_id, "task", s.uid, `${t.done_at ? "Reopened" : "Done"}: ${t.title}`);
  return done(t.done_at ? "Reopened" : "Marked done");
}

export async function mergeLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const keep = num(fd, "id");
  const dup = num(fd, "dup");
  if (!keep || !dup || keep === dup) return res(false, "Pick another lead to merge in.");
  const [a, b] = await Promise.all([one<{ name: string }>("SELECT name FROM sky_leads WHERE id = ?", [keep]), one<{ name: string; message: string | null }>("SELECT name, message FROM sky_leads WHERE id = ?", [dup])]);
  if (!a || !b) return res(false, "Lead not found.");
  await exec("UPDATE sky_lead_activities SET lead_id = ? WHERE lead_id = ?", [keep, dup]);
  await exec("INSERT IGNORE INTO sky_lead_tags (lead_id, tag) SELECT ?, tag FROM sky_lead_tags WHERE lead_id = ?", [keep, dup]);
  await exec("DELETE FROM sky_lead_tags WHERE lead_id = ?", [dup]);
  await exec("UPDATE sky_lead_tasks SET lead_id = ? WHERE lead_id = ?", [keep, dup]);
  await exec("UPDATE sky_leads SET dup_of = ? WHERE dup_of = ?", [keep, dup]);
  await exec(
    "UPDATE sky_leads SET dup_of = ?, stage_key = (SELECT stage_key FROM sky_lead_stages WHERE kind = 'lost' ORDER BY sort_order LIMIT 1), lost_reason = ?, closed_at = NOW(), owner_staff_id = NULL WHERE id = ?",
    [keep, `Merged into #${keep}`, dup],
  );
  if (b.message) await exec("UPDATE sky_leads SET message = CONCAT_WS(CHAR(10), message, ?) WHERE id = ?", [`— merged from #${dup}: ${b.message.slice(0, 400)}`, keep]);
  await logActivity(keep, "merge", s.uid, `Merged lead #${dup} (${b.name}) into this one`);
  await rescoreLead(keep);
  await log("lead.merge", keep, `#${dup} → #${keep}`);
  return done(`Merged #${dup} into this lead`);
}

export async function deleteLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  const l = await one<{ name: string; source_ref: string | null }>("SELECT name, source_ref FROM sky_leads WHERE id = ?", [id]);
  if (!l) return res(false, "Lead not found.");
  await removeLeads([id]);
  await log("lead.delete", id, l.name);
  return done("Lead deleted");
}

/** Deleting a lead that was synced from another table would just bring it back — keep a closed tombstone for those. */
async function removeLeads(ids: number[]) {
  if (!ids.length) return;
  const rows = await query<{ id: number; source_ref: string | null }>("SELECT id, source_ref FROM sky_leads WHERE id IN (?)", [ids]);
  const synced = rows.filter((r) => r.source_ref).map((r) => r.id);
  const plain = rows.filter((r) => !r.source_ref).map((r) => r.id);
  if (synced.length) {
    await exec("UPDATE sky_leads SET stage_key = (SELECT stage_key FROM sky_lead_stages WHERE kind = 'lost' ORDER BY sort_order LIMIT 1), lost_reason = 'Removed by staff', closed_at = NOW(), owner_staff_id = NULL, name = 'Removed lead', email = NULL, phone = NULL, company = NULL, message = NULL WHERE id IN (?)", [synced]);
    await exec("DELETE FROM sky_lead_tags WHERE lead_id IN (?)", [synced]);
    await exec("INSERT IGNORE INTO sky_lead_tags (lead_id, tag) SELECT id, 'removed' FROM sky_leads WHERE id IN (?)", [synced]);
  }
  if (plain.length) {
    await exec("DELETE FROM sky_lead_activities WHERE lead_id IN (?)", [plain]);
    await exec("DELETE FROM sky_lead_tags WHERE lead_id IN (?)", [plain]);
    await exec("DELETE FROM sky_lead_tasks WHERE lead_id IN (?)", [plain]);
    await exec("UPDATE sky_leads SET dup_of = NULL WHERE dup_of IN (?)", [plain]);
    await exec("DELETE FROM sky_leads WHERE id IN (?)", [plain]);
  }
}

/* ── Bulk ─────────────────────────────────────────────────────────────────────────────────── */
export async function bulkLeadsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const op = field(fd, "op");
  const s = await requirePermission(MODULE, op === "delete" ? "delete" : "edit");
  const ids = [...new Set(fd.getAll("ids").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
  if (!ids.length) return res(false, "Tick the leads you want to change.");
  const arg = field(fd, "arg");
  if (op === "stage") {
    const st = await one<{ kind: string; label: string }>("SELECT kind, label FROM sky_lead_stages WHERE stage_key = ?", [arg]);
    if (!st) return res(false, "Pick a stage.");
    let n = 0;
    for (const id of ids) if ((await moveLead(id, arg, s.uid, { reason: st.kind === "lost" ? "Closed in bulk" : null })).ok) n++;
    await log("lead.bulk", null, `${n} lead(s) → ${st.label}`, { after: { ids, stage: arg } });
    return done(`${n} lead(s) moved to ${st.label}`);
  }
  if (op === "assign") {
    const staff = arg === "none" ? null : Number(arg);
    if (staff && !(await one(`SELECT id FROM users WHERE id = ? AND ${activeStaffSql("")}`, [staff]))) return res(false, "Pick an active staff member.");
    if (arg === "auto") {
      for (const id of ids) {
        await exec("UPDATE sky_leads SET owner_staff_id = NULL WHERE id = ?", [id]);
        await autoAssign(id);
      }
    } else for (const id of ids) await assignLead(id, staff, s.uid, "bulk");
    await log("lead.bulk", null, `${ids.length} lead(s) → owner ${arg}`, { after: { ids, owner: arg } });
    return done(`${ids.length} lead(s) assigned`);
  }
  if (op === "tag" || op === "untag") {
    const tag = cleanTag(arg);
    if (!tag) return res(false, "Type a tag.");
    if (op === "tag") for (const id of ids) await exec("INSERT IGNORE INTO sky_lead_tags (lead_id, tag) VALUES (?, ?)", [id, tag]);
    else await exec("DELETE FROM sky_lead_tags WHERE tag = ? AND lead_id IN (?)", [tag, ids]);
    for (const id of ids) await rescoreLead(id);
    await log("lead.bulk", null, `${op} “${tag}” on ${ids.length} lead(s)`, { after: { ids, tag } });
    return done(`${op === "tag" ? "Tagged" : "Untagged"} ${ids.length} lead(s)`);
  }
  if (op === "priority") {
    const p = [1, 2, 3].includes(Number(arg)) ? Number(arg) : 2;
    await exec("UPDATE sky_leads SET priority = ? WHERE id IN (?)", [p, ids]);
    await log("lead.bulk", null, `priority ${p} on ${ids.length} lead(s)`, { after: { ids, priority: p } });
    return done(`${ids.length} lead(s) updated`);
  }
  if (op === "delete") {
    await removeLeads(ids);
    await log("lead.bulk", null, `deleted ${ids.length} lead(s)`, { after: { ids } });
    return done(`${ids.length} lead(s) deleted`);
  }
  return res(false, "Pick what to do with the ticked leads.");
}

/* ── Import ───────────────────────────────────────────────────────────────────────────────── */
const ALIASES: Record<string, string[]> = {
  name: ["full_name", "contact", "contact_name", "lead", "person"],
  email: ["e_mail", "mail", "email_address"],
  phone: ["mobile", "phone_number", "mobile_number", "contact_number", "whatsapp"],
  company: ["business", "business_name", "organisation", "organization", "company_name"],
  city: ["town"],
  state: ["region"],
  source: ["channel", "origin"],
  interest: ["need", "service", "product"],
  message: ["notes", "note", "comment", "comments", "details", "requirement"],
  value: ["amount", "deal_value", "budget", "estimated_value"],
  tags: ["tag", "labels"],
};
export async function importLeadsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const file = fd.get("file");
  let text = field(fd, "csv");
  if (file instanceof File && file.size > 0) {
    if (file.size > 3_000_000) return res(false, "Keep the file under 3 MB (about 20,000 rows).");
    text = await file.text();
  }
  if (!text) return res(false, "Choose a CSV file or paste the rows.");
  const { rows, missing } = parseCsvObjects(text, ALIASES);
  if (missing.length) return res(false, "The first row must have column names, with at least a “name” column.");
  if (rows.length > 5000) return res(false, "Import up to 5,000 rows at a time.");
  const known = new Set((await query<{ source_key: string }>("SELECT source_key FROM sky_lead_sources")).map((r) => r.source_key));
  let added = 0;
  let dups = 0;
  let skipped = 0;
  for (const r of rows) {
    if (!r.name || (!r.email && !r.phone)) { skipped++; continue; }
    const src = (r.source ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const out = await captureLead({
      source: known.has(src) ? src : "import", interest: r.interest || null, name: r.name, email: r.email || null, phone: r.phone || null, company: r.company || null,
      city: r.city || null, state: r.state || null, message: r.message || null, value: money(r.value ?? ""), tags: [...(r.tags ?? "").split(/[;|]/), "imported"], quiet: true,
    }).catch(() => null);
    if (!out) { skipped++; continue; }
    added++;
    if (out.dupOf) dups++;
  }
  await log("lead.import", null, `${added} imported (${dups} look like duplicates, ${skipped} skipped)`, { after: { added, dups, skipped, by: s.uid } });
  return done(`${added} lead(s) imported${dups ? `, ${dups} look like duplicates (tagged)` : ""}${skipped ? `, ${skipped} skipped (no name, e-mail or phone)` : ""}`);
}

/* ── Saved views ──────────────────────────────────────────────────────────────────────────── */
export async function saveViewAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const name = field(fd, "name").slice(0, 80);
  if (name.length < 2) return res(false, "Give the view a name.");
  const f: Record<string, string> = {};
  for (const k of FILTER_KEYS) {
    const v = field(fd, k);
    if (v) f[k as keyof LeadFilters] = v;
  }
  const tab = field(fd, "tab");
  if (tab === "board" || tab === "list") f.tab = tab;
  await exec("INSERT INTO sky_lead_views (staff_id, name, filters, is_shared) VALUES (?, ?, ?, ?)", [s.uid, name, JSON.stringify(f), field(fd, "shared") === "1" ? 1 : 0]);
  return done("View saved");
}
export async function deleteViewAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  await exec("DELETE FROM sky_lead_views WHERE id = ? AND staff_id = ?", [num(fd, "id"), s.uid]);
  return done("View removed");
}

/* ── Rules & settings ─────────────────────────────────────────────────────────────────────── */
export async function saveStageAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const key = field(fd, "stage_key").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30);
  const label = field(fd, "label").slice(0, 60);
  const kind = ["open", "won", "lost"].includes(field(fd, "kind")) ? field(fd, "kind") : "open";
  const color = /^#[0-9a-f]{6}$/i.test(field(fd, "color")) ? field(fd, "color") : "#1463ff";
  if (!key || !label) return res(false, "Give the stage a name.");
  const existing = await one<{ kind: string }>("SELECT kind FROM sky_lead_stages WHERE stage_key = ?", [key]);
  if (existing && existing.kind !== kind && (key === "new" || key === "won" || key === "lost")) return res(false, "That built-in stage keeps its type.");
  await exec(
    "INSERT INTO sky_lead_stages (stage_key, label, color, kind, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label), color = VALUES(color), kind = VALUES(kind), sort_order = VALUES(sort_order), is_active = VALUES(is_active)",
    [key, label, color, kind, num(fd, "sort_order") || 50, field(fd, "is_active") === "0" ? 0 : 1],
  );
  await audit({ action: "lead.stage.save", module: MODULE, targetType: "lead_stage", targetId: key, detail: label });
  return done("Stage saved");
}
export async function saveSourceAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const key = field(fd, "source_key");
  if (!(await one("SELECT source_key FROM sky_lead_sources WHERE source_key = ?", [key]))) return res(false, "Source not found.");
  const role = field(fd, "default_role_key") || null;
  await exec("UPDATE sky_lead_sources SET label = ?, sla_minutes = ?, default_role_key = ?, monthly_cost = ?, is_active = ? WHERE source_key = ?", [
    field(fd, "label").slice(0, 80) || key, Math.min(60 * 24 * 14, Math.max(5, num(fd, "sla_minutes") || 240)), role, money(field(fd, "monthly_cost")) ?? 0, field(fd, "is_active") === "0" ? 0 : 1, key,
  ]);
  await audit({ action: "lead.source.save", module: MODULE, targetType: "lead_source", targetId: key, detail: `${field(fd, "sla_minutes")} min, ₹${field(fd, "monthly_cost") || 0}/month` });
  return done("Source saved");
}
export async function saveScoreRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const label = field(fd, "label").slice(0, 120);
  const fieldKey = field(fd, "field");
  const op = field(fd, "op");
  if (!label) return res(false, "Describe the rule.");
  if (!["has_phone", "has_email", "has_company", "member", "message_length", "value", "source", "interest", "city", "state", "tag"].includes(fieldKey)) return res(false, "Pick what to look at.");
  if (!["yes", "no", "gte", "lte", "eq", "neq", "in"].includes(op)) return res(false, "Pick a comparison.");
  const points = Math.max(-100, Math.min(100, Math.round(Number(field(fd, "points")) || 0)));
  const value = field(fd, "value").slice(0, 160);
  if (id) await exec("UPDATE sky_lead_scoring_rules SET label = ?, field = ?, op = ?, value = ?, points = ?, is_active = ? WHERE id = ?", [label, fieldKey, op, value, points, field(fd, "is_active") === "0" ? 0 : 1, id]);
  else await exec("INSERT INTO sky_lead_scoring_rules (label, field, op, value, points, sort_order) VALUES (?, ?, ?, ?, ?, 100)", [label, fieldKey, op, value, points]);
  await audit({ action: "lead.score_rule.save", module: MODULE, targetType: "lead_score_rule", targetId: id || null, detail: `${label}: ${points >= 0 ? "+" : ""}${points}` });
  return done("Scoring rule saved — press “Re-score all leads” to apply it to existing leads");
}
export async function deleteScoreRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  await exec("DELETE FROM sky_lead_scoring_rules WHERE id = ?", [num(fd, "id")]);
  await audit({ action: "lead.score_rule.delete", module: MODULE, targetType: "lead_score_rule", targetId: num(fd, "id") });
  return done("Rule removed");
}
export async function rescoreAllAction(): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const ids = await query<{ id: number }>("SELECT id FROM sky_leads WHERE stage_key IN (SELECT stage_key FROM sky_lead_stages WHERE kind = 'open') LIMIT 5000");
  for (const r of ids) await rescoreLead(r.id);
  await audit({ action: "lead.rescore", module: MODULE, detail: `${ids.length} open lead(s)` });
  return done(`${ids.length} open lead(s) re-scored`);
}
export async function saveAssignRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const label = field(fd, "label").slice(0, 120);
  if (!label) return res(false, "Name the rule.");
  const role = field(fd, "role_key") || null;
  const staff = num(fd, "staff_id") || null;
  if (!role && !staff) return res(false, "Choose a staff role or one person to give the leads to.");
  const csv = (k: string) => field(fd, k).toLowerCase().split(",").map((x) => x.trim()).filter(Boolean).join(",").slice(0, 255) || null;
  const v = [label, Math.max(1, Math.min(9999, num(fd, "priority") || 100)), csv("match_source"), csv("match_interest"), csv("match_state"), csv("match_city"), field(fd, "min_score") ? num(fd, "min_score") : null, role, staff, field(fd, "is_active") === "0" ? 0 : 1];
  if (id) await exec("UPDATE sky_lead_assign_rules SET label = ?, priority = ?, match_source = ?, match_interest = ?, match_state = ?, match_city = ?, min_score = ?, role_key = ?, staff_id = ?, is_active = ? WHERE id = ?", [...v, id]);
  else await exec("INSERT INTO sky_lead_assign_rules (label, priority, match_source, match_interest, match_state, match_city, min_score, role_key, staff_id, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", v);
  await audit({ action: "lead.assign_rule.save", module: MODULE, targetType: "lead_assign_rule", targetId: id || null, detail: label });
  return done("Assignment rule saved");
}
export async function deleteAssignRuleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  await exec("DELETE FROM sky_lead_assign_rules WHERE id = ?", [num(fd, "id")]);
  await audit({ action: "lead.assign_rule.delete", module: MODULE, targetType: "lead_assign_rule", targetId: num(fd, "id") });
  return done("Rule removed");
}

/** Pull in what arrived through the contact forms, call-backs, guest chats, ad enquiries and webinar sign-ups, check response times. */
export async function runSweepAction(): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const out = await runLeadSweep();
  await audit({ action: "lead.sweep", module: MODULE, detail: out });
  return done(out);
}
export async function syncNowAction(): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const n = await syncLegacyLeads(true);
  return done(n ? `${n} new lead(s) pulled in` : "Everything is already in Leads");
}
