"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, query, transaction } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { flag } from "@/features/admin/flags";
import type { ActionResult } from "@/features/admin/types";
import { emitEvent } from "@/features/automation/emit";
import { notifyStaff } from "@/features/notifications/notify";
import { captureLeadSafe, logActivity } from "@/features/leads/core";
import { createEnquiry } from "@/features/enquiries";
import { field } from "@/lib/utils";
import { parseJson, parseOptions, showIf, triggeredEscalations, validateAnswer, type AnswerMap, type EscRule, type GuideQuestion } from "./lib";

const MODULE = "ventures";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const num = (fd: FormData, k: string) => Number(field(fd, k)) || 0;
const flagOn = (fd: FormData, k: string) => (fd.get(k) ? 1 : 0);
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const log = (action: string, id: number | string | null, detail: string) => audit({ action, module: MODULE, targetType: "guide", targetId: id, detail });
const touch = () => revalidatePath("/admin/ventures", "layout");
const TYPES = ["text", "textarea", "choice", "multi", "number", "yesno", "phone", "email", "city"];

/* ── editor ─────────────────────────────────────────────────────────────────────────────────── */
export async function createGuideAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const name = field(fd, "name").slice(0, 150);
  if (name.length < 3) return res(false, "Give the guide a name (at least 3 letters).");
  let slug = slugOf(name);
  if (await one("SELECT id FROM sky_guides WHERE slug = ?", [slug])) slug = `${slug}-${Date.now().toString(36).slice(-3)}`;
  const r = await exec("INSERT INTO sky_guides (slug, name, category, status, version) VALUES (?, ?, ?, 'draft', 1)", [slug, name, field(fd, "category").slice(0, 60) || "general"]);
  await log("guide.create", r.insertId, name);
  touch();
  redirect(`/admin/ventures/guides/${r.insertId}`);
}

export async function saveGuideAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const name = field(fd, "name").slice(0, 150);
  if (name.length < 3) return res(false, "Give the guide a name (at least 3 letters).");
  const slug = slugOf(field(fd, "slug") || name);
  if (await one("SELECT id FROM sky_guides WHERE slug = ? AND id <> ?", [slug, id])) return res(false, "Another guide already uses that short name.");
  const esc = field(fd, "escalation").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [q, op, v, ...note] = l.split("|").map((x) => x.trim());
    return { q: q ?? "", op: ["eq", "in", "gte", "lte", "contains"].includes(op ?? "") ? op : "eq", v: v ?? "", note: note.join(" | ") };
  }).filter((r) => r.q);
  await exec(
    `UPDATE sky_guides SET slug = ?, name = ?, category = ?, summary = ?, keywords = ?, venture_slug = ?, intro_script = ?, closing_script = ?, enquiry_category = ?, lead_interest = ?, escalate_team = ?, escalation = ?, is_active = ?, updated_by = ? WHERE id = ?`,
    [slug, name, field(fd, "category").slice(0, 60) || "general", field(fd, "summary").slice(0, 255) || null, field(fd, "keywords").slice(0, 500) || null, field(fd, "venture_slug").slice(0, 80) || null, field(fd, "intro_script") || null, field(fd, "closing_script") || null, field(fd, "enquiry_category").slice(0, 40) || null, field(fd, "lead_interest").slice(0, 40) || null, field(fd, "escalate_team").slice(0, 80) || null, JSON.stringify(esc), flagOn(fd, "is_active"), s.uid, id],
  );
  await log("guide.update", id, name);
  touch();
  return res(true, "Saved");
}

export async function saveGuideQuestionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const guide = num(fd, "guide_id");
  const label = field(fd, "label").slice(0, 200);
  const key = slugOf(field(fd, "q_key") || label).replace(/-/g, "_").slice(0, 40);
  if (!label || !key) return res(false, "A question needs a label.");
  const type = TYPES.includes(field(fd, "type")) ? field(fd, "type") : "text";
  const opts = field(fd, "options");
  if ((type === "choice" || type === "multi") && !parseOptions(opts).length) return res(false, "A choice question needs options, one per line: value | Label.");
  const vals = [key, label, field(fd, "say").slice(0, 500) || null, field(fd, "help").slice(0, 500) || null, type, opts || null, flagOn(fd, "required"), field(fd, "rule_text").slice(0, 160) || null, field(fd, "show_if").slice(0, 160) || null, num(fd, "sort_order")];
  if (id) await exec("UPDATE sky_guide_questions SET q_key = ?, label = ?, say = ?, help = ?, type = ?, options = ?, required = ?, rule_text = ?, show_if = ?, sort_order = ? WHERE id = ? AND guide_id = ?", [...vals, id, guide]);
  else await exec("INSERT INTO sky_guide_questions (q_key, label, say, help, type, options, required, rule_text, show_if, sort_order, guide_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [...vals, guide]);
  await log("guide.question.save", guide, label);
  touch();
  return res(true, "Saved");
}
export async function deleteGuideQuestionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const guide = num(fd, "guide_id");
  await exec("DELETE FROM sky_guide_questions WHERE id = ? AND guide_id = ?", [num(fd, "id"), guide]);
  await log("guide.question.delete", guide, "");
  touch();
  return res(true, "Removed");
}

export async function saveGuideAnswerAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const guide = num(fd, "guide_id");
  const title = field(fd, "title").slice(0, 220);
  const body = field(fd, "body");
  if (!title || !body) return res(false, "Write both the title and the answer.");
  const kind = ["faq", "objection", "snippet", "warning"].includes(field(fd, "kind")) ? field(fd, "kind") : "faq";
  const vals = [kind, title, body, field(fd, "keywords").slice(0, 255) || null, num(fd, "sort_order")];
  if (id) await exec("UPDATE sky_guide_answers SET kind = ?, title = ?, body = ?, keywords = ?, sort_order = ? WHERE id = ? AND guide_id = ?", [...vals, id, guide]);
  else await exec("INSERT INTO sky_guide_answers (kind, title, body, keywords, sort_order, guide_id) VALUES (?, ?, ?, ?, ?, ?)", [...vals, guide]);
  await log("guide.answer.save", guide, title);
  touch();
  return res(true, "Saved");
}
export async function deleteGuideAnswerAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const guide = num(fd, "guide_id");
  await exec("DELETE FROM sky_guide_answers WHERE id = ? AND guide_id = ?", [num(fd, "id"), guide]);
  await log("guide.answer.delete", guide, "");
  touch();
  return res(true, "Removed");
}

async function snapshot(id: number) {
  const g = await one<Record<string, unknown>>("SELECT * FROM sky_guides WHERE id = ?", [id]);
  const [questions, answers] = await Promise.all([query("SELECT * FROM sky_guide_questions WHERE guide_id = ? ORDER BY sort_order, id", [id]), query("SELECT * FROM sky_guide_answers WHERE guide_id = ? ORDER BY sort_order, id", [id])]);
  return JSON.stringify({ guide: g, questions, answers });
}

/** Freeze the guide as a new version and publish it. Agents always see the latest saved text; versions are the history. */
export async function publishGuideAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const g = await one<{ version: number; status: string }>("SELECT version, status FROM sky_guides WHERE id = ?", [id]);
  if (!g) return res(false, "That guide no longer exists.");
  const hasSnap = await one("SELECT id FROM sky_guide_versions WHERE guide_id = ?", [id]);
  const next = hasSnap ? g.version + 1 : g.version;
  await exec("INSERT INTO sky_guide_versions (guide_id, version, snapshot, note, saved_by) VALUES (?, ?, ?, ?, ?)", [id, next, await snapshot(id), field(fd, "note").slice(0, 255) || null, s.uid]);
  await exec("UPDATE sky_guides SET version = ?, status = 'published', updated_by = ? WHERE id = ?", [next, s.uid, id]);
  await log("guide.publish", id, `v${next}`);
  touch();
  return res(true, `Published as version ${next}`);
}

export async function restoreGuideVersionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const v = await one<{ snapshot: string }>("SELECT snapshot FROM sky_guide_versions WHERE guide_id = ? AND version = ?", [id, num(fd, "version")]);
  if (!v) return res(false, "That version is not stored.");
  const snap = parseJson<{ guide: Record<string, string | number | null>; questions: Record<string, string | number | null>[]; answers: Record<string, string | number | null>[] }>(v.snapshot, { guide: {}, questions: [], answers: [] });
  const cur = await one<{ version: number }>("SELECT version FROM sky_guides WHERE id = ?", [id]);
  const next = (cur?.version ?? 1) + 1;
  await transaction(async (conn) => {
    const g = snap.guide;
    await exec("UPDATE sky_guides SET name = ?, category = ?, summary = ?, keywords = ?, venture_slug = ?, intro_script = ?, closing_script = ?, enquiry_category = ?, lead_interest = ?, escalate_team = ?, escalation = ?, version = ?, updated_by = ? WHERE id = ?",
      [g.name, g.category, g.summary ?? null, g.keywords ?? null, g.venture_slug ?? null, g.intro_script ?? null, g.closing_script ?? null, g.enquiry_category ?? null, g.lead_interest ?? null, g.escalate_team ?? null, g.escalation ?? null, next, s.uid, id], conn);
    await exec("DELETE FROM sky_guide_questions WHERE guide_id = ?", [id], conn);
    await exec("DELETE FROM sky_guide_answers WHERE guide_id = ?", [id], conn);
    for (const q of snap.questions) await exec("INSERT INTO sky_guide_questions (guide_id, sort_order, q_key, label, say, help, type, options, required, rule_text, show_if) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [id, q.sort_order, q.q_key, q.label, q.say ?? null, q.help ?? null, q.type, q.options ?? null, q.required, q.rule_text ?? null, q.show_if ?? null], conn);
    for (const a of snap.answers) await exec("INSERT INTO sky_guide_answers (guide_id, sort_order, kind, title, body, keywords) VALUES (?, ?, ?, ?, ?, ?)", [id, a.sort_order, a.kind, a.title, a.body, a.keywords ?? null], conn);
    await exec("INSERT INTO sky_guide_versions (guide_id, version, snapshot, note, saved_by) VALUES (?, ?, ?, ?, ?)", [id, next, v.snapshot, `Restored from version ${num(fd, "version")}`, s.uid], conn);
  });
  await log("guide.restore", id, `v${num(fd, "version")} -> v${next}`);
  touch();
  return res(true, `Restored as version ${next}`);
}

export async function deleteGuideAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  const g = await one<{ name: string }>("SELECT name FROM sky_guides WHERE id = ?", [id]);
  if (!g) return res(false, "Already gone.");
  await transaction(async (conn) => {
    for (const t of ["sky_guide_questions", "sky_guide_answers", "sky_guide_versions"]) await exec(`DELETE FROM ${t} WHERE guide_id = ?`, [id], conn);
    await exec("DELETE FROM sky_guides WHERE id = ?", [id], conn); // runs are kept as history
  });
  await log("guide.delete", id, g.name);
  touch();
  redirect("/admin/ventures?tab=guides");
}

/* ── the console: save a call ───────────────────────────────────────────────────────────────── */
export type RunInput = {
  guideId: number;
  customer: { name: string; phone: string; email: string; city: string };
  answers: AnswerMap;
  outcome: "save" | "lead" | "enquiry" | "callback" | "escalate";
  callbackAt?: string;
  note?: string;
  seconds?: number;
};
export type RunResult = { ok: true; runId: number; leadId: number | null; enquiryCode: string | null; message: string } | { ok: false; error: string };

export async function saveRunAction(i: RunInput): Promise<RunResult> {
  const s = await requirePermission("support", "edit");
  if (!(await flag("guide_console", true))) return { ok: false, error: "The guided console is switched off." };
  const g = await one<{ id: number; slug: string; name: string; version: number; venture_slug: string | null; enquiry_category: string | null; lead_interest: string | null; escalate_team: string | null; escalation: string | null; closing_script: string | null }>(
    "SELECT id, slug, name, version, venture_slug, enquiry_category, lead_interest, escalate_team, escalation, closing_script FROM sky_guides WHERE id = ? AND is_active = 1 AND status = 'published'", [i.guideId]);
  if (!g) return { ok: false, error: "That guide is not available any more. Refresh the page." };
  const qs = await query<GuideQuestion>("SELECT q_key, label, say, help, type, options, required, rule_text, show_if FROM sky_guide_questions WHERE guide_id = ? ORDER BY sort_order, id", [g.id]);
  // Re-check every answer on the server (the browser is never trusted).
  const clean: AnswerMap = {};
  for (const q of qs) {
    const v = i.answers?.[q.q_key];
    if (v !== undefined) clean[q.q_key] = Array.isArray(v) ? v.map((x) => String(x).slice(0, 300)).slice(0, 20) : String(v).slice(0, 2000);
  }
  const name = String(i.customer?.name ?? "").trim().slice(0, 120);
  const phone = String(i.customer?.phone ?? "").trim().slice(0, 30);
  const email = String(i.customer?.email ?? "").trim().slice(0, 160).toLowerCase();
  const city = String(i.customer?.city ?? "").trim().slice(0, 80);
  if (i.outcome !== "save") {
    for (const q of qs) {
      if (!showIf(q.show_if, clean)) continue;
      const e = validateAnswer(q, clean[q.q_key]);
      if (e) return { ok: false, error: e };
    }
    if (!name) return { ok: false, error: "Add the customer's name first." };
  }
  if ((i.outcome === "lead" || i.outcome === "enquiry" || i.outcome === "callback" || i.outcome === "escalate") && !phone && !email) return { ok: false, error: "Add a phone number or e-mail so the team can reach them." };
  if (phone && !/^[0-9+\-\s]{10,15}$/.test(phone)) return { ok: false, error: "That phone number does not look right." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "That e-mail does not look right." };
  const flags = triggeredEscalations(parseJson<EscRule[]>(g.escalation, []), clean);
  const lines = qs.filter((q) => showIf(q.show_if, clean) && clean[q.q_key] !== undefined && clean[q.q_key] !== "" && !(Array.isArray(clean[q.q_key]) && (clean[q.q_key] as string[]).length === 0)).map((q) => {
    const raw = clean[q.q_key]!;
    const labels = parseOptions(q.options);
    const shown = Array.isArray(raw) ? raw.map((x) => labels.find((o) => o.v === x)?.l ?? x).join(", ") : labels.find((o) => o.v === raw)?.l ?? raw;
    return `${q.label}: ${q.type === "yesno" ? (shown === "yes" ? "Yes" : shown === "no" ? "No" : shown) : shown}`;
  });
  const summary = `Guided call - ${g.name}.\n${lines.join("\n")}${i.note ? `\nAgent note: ${i.note.slice(0, 500)}` : ""}${flags.length ? `\nFlags: ${flags.map((f) => f.note).join(" / ")}` : ""}`;
  let leadId: number | null = null;
  let enquiryId: number | null = null;
  let enquiryCode: string | null = null;
  let outcome: string = i.outcome === "save" ? "saved" : i.outcome;

  if (i.outcome === "enquiry") {
    const e = await createEnquiry({ category: g.enquiry_category || "other", need: lines.join(". ").slice(0, 900) || g.name, name, phone, email, city, source: g.venture_slug ? "venture_enquiry" : "enquiry", sourceRef: `guide:${g.slug}`.slice(0, 60), details: { guide: g.slug, version: g.version, answers: clean }, autoOffer: !g.venture_slug });
    if (!e.ok) return { ok: false, error: e.error };
    enquiryId = e.id;
    enquiryCode = e.code;
    leadId = (await one<{ lead_id: number | null }>("SELECT lead_id FROM sky_enquiries WHERE id = ?", [e.id]))?.lead_id ?? null;
  } else if (i.outcome !== "save") {
    const l = await captureLeadSafe({ source: g.venture_slug ? "venture_enquiry" : "guided_call", sourceRef: undefined, interest: g.lead_interest, name, email, phone, city, message: summary.slice(0, 2000), tags: ["guided-call", g.slug] });
    leadId = l?.id ?? null;
  }
  const r = await exec("INSERT INTO sky_guide_runs (guide_id, version, staff_id, customer_name, answers, outcome, lead_id, enquiry_id, flags, seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [g.id, g.version, s.uid, name || null, JSON.stringify(clean), outcome, leadId, enquiryId, flags.map((f) => f.note).join(" | ").slice(0, 500) || null, Math.max(0, Math.min(86400, Number(i.seconds) || 0)) || null]);
  if (leadId) {
    await logActivity(leadId, "call", s.uid, summary.slice(0, 1000));
    if (i.outcome === "callback") {
      const when = i.callbackAt ? new Date(i.callbackAt) : new Date(Date.now() + 24 * 3600_000);
      const due = Number.isNaN(when.getTime()) ? new Date(Date.now() + 24 * 3600_000) : when;
      await exec("INSERT INTO sky_lead_tasks (lead_id, title, due_at, staff_id, created_by) VALUES (?, ?, ?, ?, ?)", [leadId, `Call back: ${name} (${g.name})`.slice(0, 200), due, s.uid, s.uid]);
      await exec("UPDATE sky_leads SET next_followup_at = (SELECT MIN(due_at) FROM sky_lead_tasks WHERE lead_id = ? AND done_at IS NULL) WHERE id = ?", [leadId, leadId]);
    }
  }
  if (i.outcome === "escalate" || flags.length) {
    await notifyStaff({ topic: "leads", title: `${i.outcome === "escalate" ? "Escalated" : "Flag"}: ${g.name}${name ? ` - ${name.split(" ")[0]}` : ""}`.slice(0, 120), body: `${g.escalate_team ? `For ${g.escalate_team}. ` : ""}${flags.map((f) => f.note).join(" ") || "Agent asked for help."}`.slice(0, 300), link: leadId ? `/admin/leads/${leadId}` : "/admin/support/guide", dedupe: `guide-esc:${r.insertId}`, kind: "enquiry" });
  }
  await emitEvent("guide.run_saved", { runId: r.insertId, guide: g.slug, outcome, leadId, enquiryId }, { role: "admin", id: s.uid });
  const msg = i.outcome === "enquiry" ? `Sent to a professional as ${enquiryCode}` : i.outcome === "callback" ? "Saved. A call-back task is on the lead" : i.outcome === "escalate" ? "Saved and the team has been told" : i.outcome === "lead" ? "Saved to the CRM" : "Saved";
  return { ok: true, runId: r.insertId, leadId, enquiryCode, message: msg };
}

export async function rateRunAction(runId: number, helpful: boolean, feedback: string): Promise<{ ok: boolean }> {
  const s = await requirePermission("support", "edit");
  await exec("UPDATE sky_guide_runs SET helpful = ?, feedback = ? WHERE id = ? AND staff_id = ?", [helpful ? 1 : 0, String(feedback ?? "").slice(0, 500) || null, runId, s.uid]);
  return { ok: true };
}

