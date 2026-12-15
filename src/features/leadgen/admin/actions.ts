"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { field } from "@/lib/utils";
import { audienceKeys, audienceFacets, getAudience, membersByKeys, resolveAudience, saveAudience, searchMembers, type Facets } from "./audience";
import {
  addLeads, createBatch, getBatch, logEvent, parseFilter, parseLeadCsv, remindBatch, resolveBatchMembers, retargetBatch, sendBatch, setBatchStatus, withdrawLead, type LeadInput,
} from "./core";
import { ASSIGN_MODES, CONTACT_POLICIES, memberKey, type AssignMode, type AudienceFilter, type ContactPolicy } from "./types";

// Admin side of the lead generator. Permission module "leads"; every write is audited.
const MODULE = "leads";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const done = (m: string, id?: number) => {
  revalidatePath("/admin/leadgen", "layout");
  if (id) revalidatePath(`/admin/leadgen/${id}`);
  return res(true, m);
};
const int = (fd: FormData, k: string, d = 0) => {
  const v = Number(field(fd, k));
  return Number.isFinite(v) && field(fd, k) !== "" ? Math.round(v) : d;
};
const on = (fd: FormData, k: string) => ["on", "1", "true", "yes"].includes(field(fd, k));
const log = (action: string, batchId: number | string | null, detail: string) => audit({ action, module: MODULE, targetType: "lead_batch", targetId: batchId, detail });

/* ── Live helpers for the composer (called from client components) ─────────────────────────── */
export type Preview = { ok: boolean; count: number; byRole: Record<string, number>; sample: { key: string; name: string; business: string | null; plan: string; where: string }[]; label?: string };
export async function previewAudienceAction(input: { mode: string; filter: AudienceFilter; audienceId?: number | null }): Promise<Preview> {
  await requirePermission(MODULE, "view");
  const probe = { audience_mode: input.mode, audience_id: input.audienceId ?? null, filter_json: JSON.stringify(input.filter) };
  const members = await resolveBatchMembers(probe);
  const byRole: Record<string, number> = {};
  for (const m of members) byRole[m.role] = (byRole[m.role] ?? 0) + 1;
  return {
    ok: true, count: members.length, byRole,
    sample: members.slice(0, 8).map((m) => ({ key: memberKey(m), name: m.name, business: m.business, plan: m.plan, where: [m.city, m.state].filter(Boolean).join(", ") })),
  };
}
export async function searchMembersAction(q: string) {
  await requirePermission(MODULE, "view");
  return (await searchMembers(q)).map((m) => ({ key: memberKey(m), role: m.role, name: m.name, business: m.business, plan: m.plan, where: [m.city, m.state].filter(Boolean).join(", ") }));
}
export async function pickedLabelsAction(keys: string[]) {
  await requirePermission(MODULE, "view");
  return (await membersByKeys(keys.slice(0, 200))).map((m) => ({ key: memberKey(m), role: m.role, name: m.name, business: m.business, plan: m.plan, where: [m.city, m.state].filter(Boolean).join(", ") }));
}
export async function facetsAction(): Promise<Facets> {
  await requirePermission(MODULE, "view");
  return audienceFacets();
}

/* ── Create a batch ─────────────────────────────────────────────────────────────────────────── */
function leadsFromForm(fd: FormData): { leads: LeadInput[]; error?: string } {
  const leads: LeadInput[] = [];
  if (field(fd, "lead_name") || field(fd, "lead_phone") || field(fd, "lead_email")) {
    leads.push({
      name: field(fd, "lead_name"), phone: field(fd, "lead_phone"), email: field(fd, "lead_email"), city: field(fd, "lead_city"), state: field(fd, "lead_state"), category: field(fd, "lead_category"),
      need: field(fd, "lead_need"), budget: field(fd, "lead_budget"), brief: field(fd, "lead_brief"), notes: field(fd, "lead_notes"), assignTo: field(fd, "lead_assign"),
    });
  }
  const csv = field(fd, "csv");
  if (csv.trim()) {
    const p = parseLeadCsv(csv);
    if (p.error) return { leads, error: p.error };
    leads.push(...p.leads);
  }
  return { leads };
}

export async function createBatchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const title = field(fd, "title");
  if (title.length < 3) return res(false, "Give the batch a name you will recognise (3+ letters).");
  const mode = field(fd, "assign_mode") as AssignMode;
  if (!(mode in ASSIGN_MODES)) return res(false, "Choose how leads are handed out.");
  const policy = field(fd, "contact_policy") as ContactPolicy;
  if (!(policy in CONTACT_POLICIES)) return res(false, "Choose how contact details are handled.");
  const audienceMode = (["filter", "last", "saved", "picked"].includes(field(fd, "audience_mode")) ? field(fd, "audience_mode") : "filter") as "filter" | "last" | "saved" | "picked";
  const filter = parseFilter(field(fd, "filter"));
  let audienceId: number | null = null;
  if (audienceMode === "last" || audienceMode === "saved") {
    audienceId = int(fd, "audience_id") || null;
    if (!audienceId || !(await getAudience(audienceId))) return res(false, audienceMode === "last" ? "There is no previous user set yet — choose targeting instead." : "Choose a saved set.");
  }
  if (audienceMode === "picked" && !filter.picked.length) return res(false, "Hand-pick at least one member.");
  if (mode === "fixed" && !filter.picked.length && !field(fd, "csv").toLowerCase().includes("assign")) return res(false, "Fixed assignment needs one hand-picked member (or an assign_to column in the CSV).");
  const { leads, error } = leadsFromForm(fd);
  if (error) return res(false, error);
  if (!leads.length) return res(false, "Add a lead — fill the lead fields or paste rows.");
  const intent = field(fd, "intent") || "draft";
  const sendAt = field(fd, "send_at").replace("T", " ");
  if (intent === "schedule" && (!sendAt || new Date(sendAt.replace(" ", "T")) <= new Date())) return res(false, "Pick a time in the future to schedule.");
  const id = await createBatch(
    {
      title, source: leads.length > 1 ? (field(fd, "csv").trim() ? "csv" : "manual") : "single", assignMode: mode, maxClaims: int(fd, "max_claims", 1) || 1, contactPolicy: policy, respectCaps: on(fd, "respect_caps"),
      matchCategory: on(fd, "match_category"), matchCity: on(fd, "match_city"), expiryHours: int(fd, "expiry_hours", 72) || 72, acceptHours: int(fd, "accept_hours", 24) || 24, trackCrm: on(fd, "track_crm"),
      audienceMode, audienceId, filter, notes: field(fd, "notes"), sendAt: intent === "schedule" ? sendAt : null,
    },
    s.uid,
  );
  const added = await addLeads(id, leads, s.uid);
  await log("leadgen.batch.create", id, `${title} — ${added.added} lead(s), ${mode}, audience ${audienceMode}${added.skipped.length ? `, ${added.skipped.length} skipped` : ""}`);
  if (!added.added) {
    await exec("DELETE FROM sky_lg_batches WHERE id = ?", [id]);
    return res(false, `No lead could be used: ${added.skipped.slice(0, 3).map((x) => `row ${x.row} ${x.why}`).join("; ")}.`);
  }
  if (intent === "now") {
    const r = await sendBatch(id, s.uid);
    await log("leadgen.batch.send", id, r.ok ? `${r.members} member(s), ${r.offered} offer(s)` : `failed: ${r.error}`);
    if (!r.ok) redirect(`/admin/leadgen/${id}?notice=${encodeURIComponent(r.error ?? "Saved as a draft")}`);
  } else if (intent === "schedule") {
    await exec("UPDATE sky_lg_batches SET status = 'scheduled' WHERE id = ?", [id]);
    await logEvent({ batchId: id, event: "scheduled", detail: `for ${sendAt}`, staffId: s.uid });
  }
  revalidatePath("/admin/leadgen", "layout");
  redirect(`/admin/leadgen/${id}`);
}

/* ── Batch controls ─────────────────────────────────────────────────────────────────────────── */
export async function addLeadsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const b = await getBatch(id);
  if (!b) return res(false, "Batch not found.");
  if (["done", "cancelled"].includes(b.status)) return res(false, `This batch is ${b.status}. Start a new one.`);
  const { leads, error } = leadsFromForm(fd);
  if (error) return res(false, error);
  if (!leads.length) return res(false, "Fill the lead fields or paste rows first.");
  const r = await addLeads(id, leads, s.uid);
  await log("leadgen.lead.add", id, `${r.added} added, ${r.skipped.length} skipped`);
  if (!r.added) return res(false, `Nothing was added: ${r.skipped.slice(0, 3).map((x) => `row ${x.row} ${x.why}`).join("; ")}.`);
  return done(`${r.added} lead${r.added === 1 ? "" : "s"} added${b.status === "live" ? " and sent to the same audience" : ""}${r.skipped.length ? ` · ${r.skipped.length} skipped (${r.skipped[0]!.why})` : ""}`, id);
}

export async function sendBatchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const r = await sendBatch(id, s.uid);
  await log("leadgen.batch.send", id, r.ok ? `${r.members} member(s), ${r.offered} offer(s)` : `failed: ${r.error}`);
  return r.ok ? done(`Sent to ${r.members} member${r.members === 1 ? "" : "s"} — ${r.offered} offer${r.offered === 1 ? "" : "s"} delivered`, id) : res(false, r.error ?? "Could not send.");
}

export async function batchStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const to = field(fd, "to") as "paused" | "live" | "cancelled";
  if (!["paused", "live", "cancelled"].includes(to)) return res(false, "Unknown action.");
  const r = await setBatchStatus(id, to, s.uid);
  await log(`leadgen.batch.${to}`, id, to);
  return r.ok ? done(to === "live" ? "Resumed — delivering again" : to === "paused" ? "Paused — nothing more is delivered until you resume" : "Cancelled — open leads were taken back", id) : res(false, r.error ?? "Could not change the batch.");
}

export async function rescheduleAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const b = await getBatch(id);
  if (!b || !["draft", "scheduled"].includes(b.status)) return res(false, "Only drafts and scheduled batches can be scheduled.");
  const at = field(fd, "send_at").replace("T", " ");
  if (!at) {
    await exec("UPDATE sky_lg_batches SET status = 'draft', send_at = NULL WHERE id = ?", [id]);
    await log("leadgen.batch.unschedule", id, "back to draft");
    return done("Schedule removed — it is a draft again", id);
  }
  if (new Date(at.replace(" ", "T")) <= new Date()) return res(false, "Pick a time in the future.");
  await exec("UPDATE sky_lg_batches SET status = 'scheduled', send_at = ? WHERE id = ?", [at, id]);
  await logEvent({ batchId: id, event: "scheduled", detail: `for ${at}`, staffId: s.uid });
  await log("leadgen.batch.schedule", id, at);
  return done(`Scheduled for ${at}`, id);
}

export async function retargetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const mode = (["filter", "last", "saved", "picked"].includes(field(fd, "audience_mode")) ? field(fd, "audience_mode") : "filter") as "filter" | "last" | "saved" | "picked";
  const filter: AudienceFilter | undefined = field(fd, "filter") ? parseFilter(field(fd, "filter")) : undefined;
  const audienceId = int(fd, "audience_id") || null;
  if ((mode === "last" || mode === "saved") && (!audienceId || !(await getAudience(audienceId)))) return res(false, "Choose which set to use.");
  const r = await retargetBatch(id, { mode, audienceId, filter }, s.uid);
  await log("leadgen.batch.resend", id, `${mode}${audienceId ? ` #${audienceId}` : ""}: ${r.ok ? `${r.members} member(s), ${r.offered} new offer(s)` : r.error}`);
  return r.ok ? done(`Audience set to ${r.members} member${r.members === 1 ? "" : "s"} — ${r.offered} new offer${r.offered === 1 ? "" : "s"} delivered`, id) : res(false, r.error ?? "Could not re-send.");
}

export async function continueAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const b = await getBatch(id);
  if (!b?.audience_id) return res(false, "This batch has no audience yet.");
  const r = await retargetBatch(id, { mode: "saved", audienceId: b.audience_id }, s.uid);
  await log("leadgen.batch.continue", id, r.ok ? `${r.offered} new offer(s)` : String(r.error));
  return r.ok ? done(r.offered ? `${r.offered} more offer${r.offered === 1 ? "" : "s"} delivered to the same audience` : "Nothing more to deliver right now — caps are used up or everyone has every lead", id) : res(false, r.error ?? "Could not continue.");
}

export async function remindAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  const n = await remindBatch(id, s.uid);
  await log("leadgen.batch.remind", id, `${n} member(s)`);
  return done(n ? `Reminded ${n} member${n === 1 ? "" : "s"} who haven't answered` : "Nobody has an unanswered lead from this batch", id);
}

export async function withdrawLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = int(fd, "lead");
  const l = await one<{ batch_id: number }>("SELECT batch_id FROM sky_lg_leads WHERE id = ?", [id]);
  if (!l || !(await withdrawLead(id, s.uid))) return res(false, "That lead is not open any more.");
  await log("leadgen.lead.withdraw", l.batch_id, `lead #${id}`);
  return done("Lead taken back — open offers were closed", l.batch_id);
}

export async function deleteBatchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = int(fd, "id");
  const b = await getBatch(id);
  if (!b) return res(false, "Batch not found.");
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_lg_offers WHERE batch_id = ?", [id]);
  if (Number(used?.n)) return res(false, "Members already received leads from this batch — cancel it instead (the delivery log must stay).");
  await exec("DELETE FROM sky_lg_leads WHERE batch_id = ?", [id]);
  await exec("DELETE FROM sky_lg_batches WHERE id = ?", [id]);
  await log("leadgen.batch.delete", id, b.title);
  revalidatePath("/admin/leadgen", "layout");
  redirect("/admin/leadgen");
}

/* ── Remembered sets ────────────────────────────────────────────────────────────────────────── */
export async function saveSetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const from = int(fd, "audience_id");
  const name = field(fd, "name");
  if (name.length < 2) return res(false, "Name the set.");
  const a = await getAudience(from);
  if (!a) return res(false, "Set not found.");
  const members = await membersByKeys(await audienceKeys(from));
  const id = await saveAudience(members, { name, kind: "saved", filter: parseFilter(a.filter_json), batchId: a.source_batch_id, staffId: s.uid });
  await audit({ action: "leadgen.set.save", module: MODULE, targetType: "lead_audience", targetId: id, detail: `${name} (${members.length})` });
  return done(`Saved "${name}" — ${members.length} member${members.length === 1 ? "" : "s"}`);
}
export async function pinSetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = int(fd, "id");
  await exec("UPDATE sky_lg_audiences SET is_pinned = 1 - is_pinned WHERE id = ?", [id]);
  return done("Updated");
}
export async function deleteSetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = int(fd, "id");
  const used = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_lg_batches WHERE audience_id = ? AND status IN ('live','scheduled','paused')", [id]);
  if (Number(used?.n)) return res(false, "A live or scheduled batch is using this set.");
  await exec("DELETE FROM sky_lg_audience_members WHERE audience_id = ?", [id]);
  await exec("DELETE FROM sky_lg_audiences WHERE id = ?", [id]);
  await audit({ action: "leadgen.set.delete", module: MODULE, targetType: "lead_audience", targetId: id });
  return done("Set removed");
}

/* ── Caps & member settings ─────────────────────────────────────────────────────────────────── */
export async function updateCapAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const key = field(fd, "cap_key");
  const per = int(fd, "per_day", -1);
  if (per < 0 || per > 500) return res(false, "Enter a daily number between 0 and 500.");
  const r = await exec("UPDATE sky_lg_caps SET per_day = ? WHERE cap_key = ?", [per, key]);
  if (!r.affectedRows) return res(false, "Unknown plan.");
  await audit({ action: "leadgen.cap.update", module: MODULE, targetType: "lead_cap", targetId: key, detail: `${key}: ${per}/day` });
  return done(`${key[0]!.toUpperCase()}${key.slice(1)} now gets up to ${per} a day`);
}
export async function memberSettingAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const ref = field(fd, "member").trim();
  const m = /^(entrepreneur|vendor|retailer):(\d+)$/.exec(ref);
  if (!m) return res(false, "Search and pick a member first.");
  const found = (await membersByKeys([ref]))[0];
  if (!found) return res(false, "That member is not active.");
  const paused = on(fd, "paused") ? 1 : 0;
  const capRaw = field(fd, "cap_override");
  const cap = capRaw === "" ? null : Math.max(0, Math.min(500, Math.round(Number(capRaw) || 0)));
  await exec(
    "INSERT INTO sky_lg_member_settings (member_role, member_id, paused, cap_override, note, updated_by) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE paused = VALUES(paused), cap_override = VALUES(cap_override), note = VALUES(note), updated_by = VALUES(updated_by)",
    [m[1], Number(m[2]), paused, cap, field(fd, "note").slice(0, 200) || null, s.uid],
  );
  await audit({ action: "leadgen.member.setting", module: MODULE, targetType: found.role, targetId: found.id, detail: `${found.name}: ${paused ? "paused" : "active"}, cap ${cap ?? "plan default"}` });
  return done(`${found.name}: ${paused ? "no Sky leads (paused)" : cap === null ? "plan default" : `${cap} a day`}`);
}
export async function clearMemberSettingAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const role = field(fd, "role");
  const id = int(fd, "id");
  await exec("DELETE FROM sky_lg_member_settings WHERE member_role = ? AND member_id = ?", [role, id]);
  await audit({ action: "leadgen.member.setting_clear", module: MODULE, targetType: role, targetId: id });
  return done("Back to the plan default");
}

// keep the unused-import linter quiet for helpers re-used by pages
export type { Facets };
void resolveAudience;
