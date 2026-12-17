"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, transaction } from "@/lib/db";
import { field } from "@/lib/utils";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { getStaffAccess } from "@/features/admin/rbac";
import { addNote, getApp, getJob, moveStage, postMessage, scheduleInterview, setInterviewStatus, tellCompany, uniqueSlug } from "./core";
import { removeResume } from "./files";
import { parseJob } from "./parse";
import { scopeFor, skyCandidate } from "./queries";
import { JOB_STATUSES, STAGES, type ActionState, type Stage } from "./types";

// Sky HR desk actions (permission module `hiring`). Staff with a scope (office / city / team) only reach candidates inside it.
const fail = (error: string): ActionState => ({ ok: false, error, at: Date.now() });
const ok = (message: string, id?: number): ActionState => ({ ok: true, message, id, at: Date.now() });
const refresh = () => {
  revalidatePath("/admin/hiring", "layout");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/[slug]", "page");
};

async function staff(action: "edit" | "delete" | "export" = "edit") {
  const s = await requirePermission("hiring", action);
  const a = await getStaffAccess();
  return { s, scope: await scopeFor(s.uid, !a || a.isOwner || a.isAll) };
}
async function reach(appId: number, st: Awaited<ReturnType<typeof staff>>) {
  return skyCandidate(appId, st.scope, st.s.uid); // null when the candidate is outside the person's scope
}

export async function adminSaveJobAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { s } = await staff();
  const id = Number(field(fd, "id")) || 0;
  const parsed = parseJob(fd);
  if (!parsed.ok) return fail(parsed.error);
  const v = parsed.v;
  const company = field(fd, "company_name").slice(0, 160) || "Sky Brand";
  const existing = id ? await getJob(id) : null;
  if (id && (!existing || existing.owner_kind !== "sky")) return fail("Only Sky's own postings are edited here. Other companies' postings are reviewed (approve, send back, close) but not rewritten.");
  const status = field(fd, "intent") === "publish" ? "open" : (existing?.status ?? "draft");
  if (!existing) {
    const r = await exec(
      `INSERT INTO sky_opportunities (slug, owner_kind, owner_id, company_name, title, kind, category, summary, description, requirements, perks, skills, location_mode, city, state, country_code, pay_min, pay_max, pay_period,
         show_pay, openings, experience_min, hire_mode, status, apply_by, posted_at, created_by_role, created_by)
       VALUES (?, 'sky', 0, ?, ?,?,?,?,?,?,?,?,?,?,?, 'IN', ?,?,?,?,?,?, 'sky', ?, ?, ?, 'admin', ?)`,
      [await uniqueSlug(v.title), company, v.title, v.kind, v.category, v.summary, v.description, v.requirements, v.perks, v.skills, v.location_mode, v.city, v.state, v.pay_min, v.pay_max, v.pay_period, v.show_pay, v.openings, v.experience_min, status, v.apply_by, status === "open" ? new Date() : null, s.uid],
    );
    await audit({ action: "hiring.job.create", module: "hiring", targetType: "job", targetId: r.insertId, detail: v.title });
    refresh();
    redirect(`/admin/hiring/jobs/${r.insertId}?saved=1`);
  }
  await exec(
    `UPDATE sky_opportunities SET company_name=?, title=?, kind=?, category=?, summary=?, description=?, requirements=?, perks=?, skills=?, location_mode=?, city=?, state=?, pay_min=?, pay_max=?, pay_period=?, show_pay=?,
       openings=?, experience_min=?, apply_by=?, status=?, posted_at = IF(? = 'open' AND posted_at IS NULL, NOW(), posted_at) WHERE id = ? AND owner_kind = 'sky'`,
    [company, v.title, v.kind, v.category, v.summary, v.description, v.requirements, v.perks, v.skills, v.location_mode, v.city, v.state, v.pay_min, v.pay_max, v.pay_period, v.show_pay, v.openings, v.experience_min, v.apply_by, status, status, id],
  );
  await audit({ action: "hiring.job.update", module: "hiring", targetType: "job", targetId: id, detail: v.title });
  refresh();
  return ok(status === "open" && existing.status !== "open" ? "Published." : "Saved.", id);
}

export async function jobDecisionAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { s } = await staff();
  const job = await getJob(Number(field(fd, "id")));
  if (!job) return fail("Posting not found.");
  const d = field(fd, "decision");
  const note = field(fd, "note").slice(0, 300);
  let status: string | null = null;
  if (d === "approve") { if (!["pending", "paused", "rejected", "draft"].includes(job.status)) return fail("Only pending postings can be approved."); status = "open"; }
  else if (d === "reject") { if (note.length < 5) return fail("Tell the company why (at least a short sentence). They will see it."); status = "rejected"; }
  else if (d === "pause") status = "paused";
  else if (d === "close") status = "closed";
  else if (d === "reopen") status = "open";
  else if (d === "feature" || d === "unfeature") {
    await exec("UPDATE sky_opportunities SET is_featured = ? WHERE id = ?", [d === "feature" ? 1 : 0, job.id]);
    await audit({ action: `hiring.job.${d}`, module: "hiring", targetType: "job", targetId: job.id, detail: job.title });
    refresh();
    return ok(d === "feature" ? "Featured at the top of Opportunities." : "No longer featured.");
  } else return fail("Choose what to do.");
  if (!(JOB_STATUSES as readonly string[]).includes(status!)) return fail("Choose what to do.");
  await exec("UPDATE sky_opportunities SET status = ?, review_note = ?, posted_at = IF(? = 'open' AND posted_at IS NULL, NOW(), posted_at) WHERE id = ?", [status, d === "reject" ? note : d === "approve" ? null : job.review_note, status, job.id]);
  await audit({ action: `hiring.job.${d}`, module: "hiring", targetType: "job", targetId: job.id, detail: `${job.title} → ${status}${note ? `: ${note}` : ""}`, before: { status: job.status }, after: { status } });
  if (d === "approve") await tellCompany(job, `Your posting is live: ${job.title}`, "Sky approved it. Candidates can apply now.", `/engine/hiring/${job.id}`);
  if (d === "reject") await tellCompany(job, `Posting needs changes: ${job.title}`, note, `/engine/hiring/${job.id}/edit`);
  void s;
  refresh();
  return ok(d === "approve" ? "Approved and live." : d === "reject" ? "Sent back to the company with your note." : `Posting ${status}.`);
}

export async function assignHrAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff();
  const appId = Number(field(fd, "app_id"));
  const who = Number(field(fd, "hr")) || null;
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  if (who) {
    const okStaff = await one("SELECT user_id FROM sky_staff_profiles WHERE user_id = ? AND status = 'active'", [who]);
    if (!okStaff) return fail("Choose an active HR person.");
  }
  await exec("UPDATE sky_job_applications SET hr_owner = ? WHERE id = ?", [who, appId]);
  await audit({ action: "hiring.assign", module: "hiring", targetType: "application", targetId: appId, detail: who ? `Assigned to staff ${who}` : "Unassigned" });
  refresh();
  return ok(who ? "Assigned." : "Back in the shared queue.");
}

export async function skyMoveAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff();
  const appId = Number(field(fd, "app_id"));
  const to = field(fd, "to") as Stage;
  if (!(STAGES as readonly string[]).includes(to)) return fail("Choose a stage.");
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  const r = await moveStage(appId, to, { kind: "sky_hr", uid: st.s.uid, name: st.s.name }, { note: field(fd, "note"), summary: field(fd, "summary") });
  if (r.ok) await audit({ action: "hiring.move", module: "hiring", targetType: "application", targetId: appId, detail: `→ ${to}` });
  refresh();
  return r.ok ? ok(r.message) : fail(r.error);
}

export async function skyNoteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff();
  const appId = Number(field(fd, "app_id"));
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  const r = await addNote(appId, "sky", { kind: "sky_hr", uid: st.s.uid, name: st.s.name }, field(fd, "body"), field(fd, "score") ? Number(field(fd, "score")) : null);
  refresh();
  return r.ok ? ok("Note saved. Only Sky HR sees it.") : fail(r.error);
}

export async function skyMessageAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff();
  const appId = Number(field(fd, "app_id"));
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  const r = await postMessage(appId, { kind: "sky_hr", uid: st.s.uid, name: `${st.s.name} (Sky HR)` }, field(fd, "body"));
  refresh();
  return r.ok ? ok("Message sent to the candidate.") : fail(r.error);
}

export async function skyInterviewAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff();
  const appId = Number(field(fd, "app_id"));
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  const r = await scheduleInterview(appId, { kind: "sky_hr", uid: st.s.uid, name: st.s.name }, {
    round: field(fd, "round") || "sky_hr", mode: field(fd, "mode"), at: field(fd, "at"), minutes: Number(field(fd, "minutes")) || 20, where: field(fd, "where"), interviewer: field(fd, "interviewer") || st.s.name,
  });
  refresh();
  return r.ok ? ok("Scheduled. The candidate has been told.") : fail(r.error);
}

export async function skyInterviewStatusAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff();
  const appId = Number(field(fd, "app_id"));
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  const done = await setInterviewStatus(Number(field(fd, "iv_id")), appId, field(fd, "status"), field(fd, "feedback"));
  refresh();
  return done ? ok("Updated.") : fail("Interview not found.");
}

const SETTING_KEYS = ["moderate_posts", "limit_spark", "limit_ignite", "limit_ascend", "limit_summit", "limit_titan", "limit_empire", "sky_screening_min_plan", "sla_screening_hours"];
export async function saveHiringSettingsAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  await staff("edit");
  const rows: [string, string][] = [];
  for (const k of SETTING_KEYS) {
    let v = k === "moderate_posts" ? (fd.get(k) ? "1" : "0") : field(fd, k);
    if (k.startsWith("limit_") || k === "sla_screening_hours") {
      const n = Number.parseInt(v, 10);
      if (!Number.isFinite(n) || n < 0 || n > 10_000) return fail(`${k.replace("limit_", "Limit for ")} must be a whole number.`);
      v = String(n);
    }
    if (k === "sky_screening_min_plan" && !["spark", "ignite", "ascend", "summit", "titan", "empire"].includes(v)) return fail("Choose a plan for Sky screening.");
    rows.push([k, v]);
  }
  await transaction(async (conn) => {
    for (const [k, v] of rows) await exec("INSERT INTO sky_hiring_settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)", [k, v], conn);
  });
  await audit({ action: "hiring.settings", module: "hiring", detail: rows.map(([k, v]) => `${k}=${v}`).join(", ") });
  refresh();
  return ok("Hiring settings saved.");
}

/** Right to erasure: removes a candidate's application, history, messages and CV file for good. */
export async function eraseCandidateAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const st = await staff("delete");
  const appId = Number(field(fd, "app_id"));
  if (!(await reach(appId, st))) return fail("Candidate not found.");
  const app = await getApp(appId);
  if (!app) return fail("Candidate not found.");
  await transaction(async (conn) => {
    for (const t of ["sky_application_events", "sky_application_notes", "sky_application_messages", "sky_interviews"]) await exec(`DELETE FROM ${t} WHERE application_id = ?`, [appId], conn);
    await exec("DELETE FROM sky_job_applications WHERE id = ?", [appId], conn);
  });
  await removeResume(app.resume_path);
  await audit({ action: "hiring.erase", module: "hiring", targetType: "application", targetId: appId, detail: `Erased candidate record (job ${app.job_id})` });
  refresh();
  redirect("/admin/hiring?erased=1");
}

