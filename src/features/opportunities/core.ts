import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { exec, one, query, transaction } from "@/lib/db";
import { memo } from "@/lib/memo";
import { slugify } from "@/lib/format";
import { env } from "@/lib/env";
import { notify } from "@/features/notifications/notify";
import { sendMail } from "@/features/auth/mail";
import { planRank } from "@/features/home/planRank";
import { DEFAULT_LIMITS, FLOW, STAGE_FOR_CANDIDATE, STAGE_LABEL, type Stage } from "./types";

// Opportunities core: settings, plan limits, the stage machine and everything that writes to a pipeline.
// Every write goes through here so the visibility rules (who may see which candidate) live in one place. Docs: docs/modules/opportunities.md

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");

/* ── settings + plan limits ─────────────────────────────────────────────────────────────────────────────────────────────── */
export async function hiringSettings(): Promise<Record<string, string>> {
  return memo("hiring:settings", 20_000, async () => {
    const rows = await query<{ skey: string; svalue: string }>("SELECT skey, svalue FROM sky_hiring_settings").catch(() => []);
    return Object.fromEntries(rows.map((r) => [r.skey, r.svalue]));
  }, ["sky_hiring_settings"]);
}

const PLAN_KEY = (plan: string | null | undefined): string => {
  const r = planRank(plan);
  return r >= 6 ? "empire" : r >= 5 ? "titan" : r >= 4 ? "summit" : r >= 3 ? "ascend" : r >= 2 ? "ignite" : "spark";
};
export const planTierKey = PLAN_KEY;

/** How many live postings (pending + open + paused) a plan may hold at once. */
export async function postLimit(plan: string | null | undefined): Promise<number> {
  const s = await hiringSettings();
  const k = PLAN_KEY(plan);
  const v = Number.parseInt(s[`limit_${k}`] ?? "", 10);
  return Number.isFinite(v) && v >= 0 ? v : DEFAULT_LIMITS[k]!;
}
export async function canUseSkyScreening(plan: string | null | undefined): Promise<boolean> {
  const s = await hiringSettings();
  const min = s.sky_screening_min_plan || "ignite";
  return planRank(plan) >= (planRank(min) || 2);
}
export async function livePostCount(entrepreneurId: number): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_opportunities WHERE owner_kind = 'entrepreneur' AND owner_id = ? AND status IN ('pending','open','paused')", [entrepreneurId]);
  return Number(r?.n ?? 0);
}
export async function moderationOn(): Promise<boolean> {
  return (await hiringSettings()).moderate_posts !== "0";
}

export async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title).slice(0, 60) || "opportunity";
  for (let i = 0; i < 6; i++) {
    const slug = `${base}-${randomBytes(3).toString("hex")}`;
    if (!(await one("SELECT id FROM sky_opportunities WHERE slug = ?", [slug]))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/* ── rows ───────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export type JobRow = {
  id: number; slug: string; owner_kind: "sky" | "entrepreneur"; owner_id: number; company_name: string; company_logo: string | null; company_site: string | null;
  title: string; kind: string; category: string; summary: string | null; description: string; requirements: string | null; perks: string | null; skills: string | null;
  location_mode: string; city: string | null; state: string | null; country_code: string; pay_min: number | null; pay_max: number | null; pay_period: string; show_pay: number;
  openings: number; experience_min: number; hire_mode: "sky" | "direct"; status: string; review_note: string | null; is_featured: number; apply_by: string | null; posted_at: string | null; views: number; created_at: string; updated_at: string;
};
export type AppRow = {
  id: number; job_id: number; applicant_role: string | null; applicant_id: number | null; name: string; email: string; phone: string | null; city: string | null; headline: string | null;
  cover_note: string | null; experience_years: number | null; expected_pay: string | null; notice_days: number | null; portfolio_url: string | null;
  resume_path: string | null; resume_name: string | null; resume_mime: string | null; resume_size: number | null; stage: Stage; stage_changed_at: string;
  visible_to_company: number; shared_at: string | null; hr_owner: number | null; sky_score: number | null; company_score: number | null; reject_reason: string | null;
  rejected_by: "sky" | "company" | null; hired_at: string | null; created_at: string; token_hash: string | null;
};
export const getJob = (id: number) => one<JobRow>("SELECT * FROM sky_opportunities WHERE id = ?", [id]);
export const getApp = (id: number) => one<AppRow>("SELECT * FROM sky_job_applications WHERE id = ?", [id]);

export type Actor = { kind: "sky_hr" | "company" | "candidate" | "system"; uid: number; name: string };

/* ── the stage machine ──────────────────────────────────────────────────────────────────────────────────────────────────── */
type JobMode = Pick<JobRow, "hire_mode" | "owner_kind">;
type AppState = Pick<AppRow, "stage" | "visible_to_company" | "rejected_by">;

/** Where may `actor` move this candidate next? Pure, so the UI and the server action agree. */
export function allowedMoves(app: AppState, job: JobMode, actor: "sky_hr" | "company"): Stage[] {
  const st = app.stage;
  if (st === "hired" || st === "withdrawn") return [];
  const skyOwnsJob = job.owner_kind === "sky";
  const screening: Stage[] = [];
  if (actor === "sky_hr" && job.hire_mode === "sky" && !app.visible_to_company) {
    if (st === "applied") screening.push("sky_screening", "shortlisted", "rejected");
    else if (st === "sky_screening") screening.push("shortlisted", "rejected");
    else if (st === "rejected" && app.rejected_by === "sky") screening.push("sky_screening");
  }
  const companyMoves: Stage[] = [];
  const mayRunCompanyRounds = actor === "company" || (actor === "sky_hr" && skyOwnsJob);
  if (mayRunCompanyRounds && (app.visible_to_company || job.hire_mode === "direct" || skyOwnsJob)) {
    if (st === "applied" && job.hire_mode === "direct") companyMoves.push("shortlisted", "rejected");
    else if (st === "shortlisted") companyMoves.push("company_hr", "interview", "rejected");
    else if (st === "company_hr") companyMoves.push("shortlisted", "interview", "rejected");
    else if (st === "interview") companyMoves.push("company_hr", "offer", "rejected");
    else if (st === "offer") companyMoves.push("interview", "hired", "rejected");
    else if (st === "rejected" && app.rejected_by === "company") companyMoves.push("shortlisted");
    else if (st === "rejected" && app.rejected_by === "sky" && skyOwnsJob) companyMoves.push("shortlisted");
  }
  return [...new Set([...screening, ...companyMoves])];
}

/** Stages shown on the candidate's progress bar for this kind of posting. */
export const flowFor = (job: JobMode): Stage[] => (job.hire_mode === "direct" && job.owner_kind !== "sky" ? FLOW.filter((s) => s !== "sky_screening") : FLOW);

/* ── events, notes, messages ────────────────────────────────────────────────────────────────────────────────────────────── */
export async function addEvent(appId: number, e: { who: "candidate" | "sky_hr" | "company" | "system"; actorId?: number | null; from?: string | null; to?: string | null; note?: string | null; toCandidate?: boolean; toCompany?: boolean }) {
  await exec(
    "INSERT INTO sky_application_events (application_id, who, actor_id, from_stage, to_stage, note, to_candidate, to_company) VALUES (?,?,?,?,?,?,?,?)",
    [appId, e.who, e.actorId ?? null, e.from ?? null, e.to ?? null, e.note ? e.note.slice(0, 500) : null, e.toCandidate === false ? 0 : 1, e.toCompany === false ? 0 : 1],
  );
}

/** Tell a candidate: inbox notification for members, e-mail for guests. Never throws. */
export async function tellCandidate(app: Pick<AppRow, "applicant_role" | "applicant_id" | "email" | "name">, title: string, body: string, appId: number) {
  try {
    if (app.applicant_role && app.applicant_id) {
      await notify({ to: { role: app.applicant_role, id: app.applicant_id }, topic: "general", title, body, link: `/opportunities/mine#a${appId}`, channels: ["push", "email"] });
    } else {
      await sendMail({ to: app.email, subject: title, text: `Hi ${app.name.split(" ")[0] || "there"},\n\n${body}\n\nSee where you stand: ${env.appUrl}/opportunities/track (we will email you a fresh private link).\n` });
    }
  } catch { /* never block hiring work on a notification */ }
}
export async function tellCompany(job: Pick<JobRow, "owner_kind" | "owner_id">, title: string, body: string, link: string) {
  if (job.owner_kind !== "entrepreneur") return;
  await notify({ to: { role: "entrepreneur", id: job.owner_id }, topic: "general", title, body, link });
}

/** Staff who can open the HR desk (owner, full-access roles or a role with hiring:view). Optionally just the assigned person. */
export async function hrTargets(assigned?: number | null) {
  if (assigned) return [{ role: "admin", id: assigned }];
  const rows = await query<{ user_id: number }>(
    `SELECT DISTINCT p.user_id FROM sky_staff_profiles p
     LEFT JOIN sky_admin_roles r ON r.id = p.role_id
     LEFT JOIN sky_admin_role_perms rp ON rp.role_id = p.role_id AND rp.module = 'hiring' AND rp.can_view = 1
     WHERE p.status = 'active' AND (p.is_owner = 1 OR r.is_all = 1 OR rp.role_id IS NOT NULL) LIMIT 25`,
  ).catch(() => []);
  return rows.map((r) => ({ role: "admin", id: r.user_id }));
}
export async function tellHr(title: string, body: string, link: string, assigned?: number | null) {
  try {
    const to = await hrTargets(assigned);
    if (to.length) await notify({ to, topic: "general", title, body, link });
  } catch { /* ignore */ }
}

/* ── moving a candidate ─────────────────────────────────────────────────────────────────────────────────────────────────── */
export type MoveResult = { ok: true; message: string; closedJob?: boolean } | { ok: false; error: string };

export async function moveStage(appId: number, to: Stage, actor: Actor, opts: { note?: string; summary?: string } = {}): Promise<MoveResult> {
  const app = await getApp(appId);
  if (!app) return { ok: false, error: "Candidate not found." };
  const job = await getJob(app.job_id);
  if (!job) return { ok: false, error: "Posting not found." };
  if (actor.kind !== "sky_hr" && actor.kind !== "company") return { ok: false, error: "Not allowed." };
  const moves = allowedMoves(app, job, actor.kind);
  if (!moves.includes(to)) return { ok: false, error: `You can't move this candidate from "${STAGE_LABEL[app.stage]}" to "${STAGE_LABEL[to]}".` };
  const note = (opts.note ?? "").trim();
  if (to === "rejected" && note.length < 3) return { ok: false, error: "Add a short, kind reason (the candidate sees it)." };

  const shares = actor.kind === "sky_hr" && job.hire_mode === "sky" && to === "shortlisted" && !app.visible_to_company;
  const reopening = app.stage === "rejected" && to !== "rejected";
  let closedJob = false;
  await transaction(async (conn) => {
    await exec(
      `UPDATE sky_job_applications SET stage = ?, stage_changed_at = NOW(),
         visible_to_company = IF(?, 1, visible_to_company), shared_at = IF(?, NOW(), shared_at),
         reject_reason = ?, rejected_by = ?, hired_at = IF(? = 'hired', NOW(), NULL),
         hr_owner = IF(? AND hr_owner IS NULL, ?, hr_owner)
       WHERE id = ?`,
      [to, shares ? 1 : 0, shares ? 1 : 0, to === "rejected" ? note.slice(0, 300) : reopening ? null : app.reject_reason, to === "rejected" ? (actor.kind === "sky_hr" ? "sky" : "company") : reopening ? null : app.rejected_by, to, actor.kind === "sky_hr" ? 1 : 0, actor.uid, appId],
      conn,
    );
    const sharedAfter = app.visible_to_company === 1 || shares || job.hire_mode === "direct";
    await addEvent(appId, { who: actor.kind, actorId: actor.uid, from: app.stage, to, note: to === "rejected" || actor.kind === "company" ? note : actor.kind === "sky_hr" ? note : null, toCandidate: true, toCompany: sharedAfter });
    if (to === "rejected") await exec("UPDATE sky_interviews SET status = 'cancelled' WHERE application_id = ? AND status = 'scheduled'", [appId]);
    if (shares && opts.summary?.trim()) {
      await addEvent(appId, { who: "sky_hr", actorId: actor.uid, to, note: `Sky HR summary: ${opts.summary.trim().slice(0, 460)}`, toCandidate: false, toCompany: true });
    }
    if (to === "hired") {
      const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_job_applications WHERE job_id = ? AND stage = 'hired'", [job.id], conn);
      if (Number(r?.n ?? 0) >= job.openings && job.status === "open") {
        await exec("UPDATE sky_opportunities SET status = 'closed' WHERE id = ?", [job.id], conn);
        closedJob = true;
      }
    }
  });

  const first = app.name.split(" ")[0] || "there";
  const what = to === "rejected" ? `Thank you for applying for ${job.title} at ${job.company_name}. They will not move forward this time. ${note}` : `${STAGE_FOR_CANDIDATE[to]} for ${job.title} at ${job.company_name}.${note ? ` ${note}` : ""}`;
  await tellCandidate(app, to === "hired" ? `Congratulations ${first}! You are hired` : `Update on your application: ${STAGE_LABEL[to]}`, what, appId);
  if (shares) await tellCompany(job, `New shortlisted candidate for ${job.title}`, `${app.name} was screened by Sky HR and is ready for your round.`, `/engine/hiring/${job.id}/a/${appId}`);
  if (to === "hired" && actor.kind === "company") await tellHr(`Hired: ${app.name} for ${job.title}`, `${job.company_name} marked the candidate as hired.`, `/admin/hiring/applications/${appId}`);
  return { ok: true, message: `Moved to ${STAGE_LABEL[to]}.`, closedJob };
}

export async function withdrawApplication(appId: number, by: { role: string | null; id: number | null; guestHash?: string | null }): Promise<MoveResult> {
  const app = await getApp(appId);
  if (!app) return { ok: false, error: "Application not found." };
  const mine = Boolean((by.role && by.id && app.applicant_role === by.role && app.applicant_id === by.id) || (by.guestHash && app.applicant_role === null && by.guestHash === app.token_hash));
  if (!mine) return { ok: false, error: "Application not found." };
  if (["hired", "rejected", "withdrawn"].includes(app.stage)) return { ok: false, error: "This application is already closed." };
  await exec("UPDATE sky_job_applications SET stage = 'withdrawn', stage_changed_at = NOW() WHERE id = ?", [appId]);
  await exec("UPDATE sky_interviews SET status = 'cancelled' WHERE application_id = ? AND status = 'scheduled'", [appId]);
  await addEvent(appId, { who: "candidate", from: app.stage, to: "withdrawn", note: "Withdrawn by the candidate", toCompany: app.visible_to_company === 1 });
  const job = await getJob(app.job_id);
  if (job) {
    if (app.visible_to_company) await tellCompany(job, `${app.name} withdrew`, `The candidate withdrew from ${job.title}.`, `/engine/hiring/${job.id}/a/${appId}`);
    else if (job.hire_mode === "sky" || job.owner_kind === "sky") await tellHr(`${app.name} withdrew`, `Withdrawn application for ${job.title}.`, `/admin/hiring/applications/${appId}`, app.hr_owner);
  }
  return { ok: true, message: "Your application was withdrawn." };
}
/* ── notes, messages, interviews ────────────────────────────────────────────────────────────────────────────────────────── */
export async function addNote(appId: number, scope: "sky" | "company", author: Actor, body: string, score?: number | null) {
  const text = body.trim().slice(0, 2000);
  if (text.length < 2 && score == null) return { ok: false as const, error: "Write a note or give a score." };
  const sc = score != null && Number.isFinite(score) ? Math.max(1, Math.min(10, Math.round(score))) : null;
  await exec("INSERT INTO sky_application_notes (application_id, scope, author_id, author_name, body, score) VALUES (?,?,?,?,?,?)", [appId, scope, author.uid, author.name.slice(0, 120), text || `Score ${sc}/10`, sc]);
  if (sc != null) await exec(`UPDATE sky_job_applications SET ${scope === "sky" ? "sky_score" : "company_score"} = ? WHERE id = ?`, [sc, appId]);
  return { ok: true as const };
}

export async function postMessage(appId: number, from: Actor, body: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const text = body.trim().slice(0, 2000);
  if (text.length < 2) return { ok: false, error: "Write a message." };
  const app = await getApp(appId);
  if (!app) return { ok: false, error: "Application not found." };
  const job = await getJob(app.job_id);
  if (!job) return { ok: false, error: "Posting not found." };
  if (["withdrawn"].includes(app.stage) && from.kind !== "candidate") return { ok: false, error: "The candidate withdrew." };
  await exec("INSERT INTO sky_application_messages (application_id, sender, sender_id, sender_name, body, read_by_candidate) VALUES (?,?,?,?,?,?)", [appId, from.kind === "system" ? "sky_hr" : from.kind, from.uid || null, from.name.slice(0, 120), text, from.kind === "candidate" ? 1 : 0]);
  if (from.kind === "candidate") {
    if (app.visible_to_company && job.owner_kind === "entrepreneur") await tellCompany(job, `Message from ${app.name}`, text.slice(0, 120), `/engine/hiring/${job.id}/a/${appId}`);
    if (job.hire_mode === "sky" || job.owner_kind === "sky") await tellHr(`Message from ${app.name}`, text.slice(0, 120), `/admin/hiring/applications/${appId}`, app.hr_owner);
  } else {
    await tellCandidate(app, `New message about ${job.title}`, `${from.kind === "sky_hr" ? "Sky HR" : job.company_name}: ${text.slice(0, 300)}`, appId);
  }
  return { ok: true };
}

export type InterviewInput = { round: string; mode: string; at: string; minutes: number; where: string; interviewer: string };
export async function scheduleInterview(appId: number, by: Actor, i: InterviewInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const app = await getApp(appId);
  const job = app ? await getJob(app.job_id) : null;
  if (!app || !job) return { ok: false, error: "Candidate not found." };
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(i.at.trim());
  if (!m) return { ok: false, error: "Choose a date and time." };
  const stamp = `${m[1]} ${m[2]}:00`; // times are IST wall-clock, stored as typed
  const when = new Date(`${m[1]}T${m[2]}:00+05:30`);
  if (Number.isNaN(when.getTime())) return { ok: false, error: "Choose a date and time." };
  if (when.getTime() < Date.now() - 60_000) return { ok: false, error: "Pick a time in the future (IST)." };
  if (["hired", "rejected", "withdrawn"].includes(app.stage)) return { ok: false, error: "This candidate's pipeline is closed." };
  const round = ["sky_hr", "company_hr", "technical", "final"].includes(i.round) ? i.round : "company_hr";
  if (by.kind === "company" && round === "sky_hr") return { ok: false, error: "Sky HR calls are set by Sky." };
  const mode = ["phone", "video", "onsite"].includes(i.mode) ? i.mode : "video";
  await exec(
    "INSERT INTO sky_interviews (application_id, round_kind, mode, scheduled_at, duration_min, where_or_link, interviewer, set_by, set_by_id) VALUES (?,?,?,?,?,?,?,?,?)",
    [appId, round, mode, stamp, Math.max(10, Math.min(240, i.minutes || 30)), i.where.slice(0, 255) || null, i.interviewer.slice(0, 120) || null, by.kind === "company" ? "company" : "sky_hr", by.uid],
  );
  await addEvent(appId, { who: by.kind === "company" ? "company" : "sky_hr", actorId: by.uid, note: `Interview scheduled: ${stamp.slice(0, 16)} (${mode})`, toCompany: app.visible_to_company === 1 || job.hire_mode === "direct" });
  await tellCandidate(app, `Interview scheduled for ${job.title}`, `${stamp.slice(0, 16).replace(" ", " at ")} IST, ${mode}${i.where ? ` (${i.where})` : ""}. ${i.interviewer ? `With ${i.interviewer}.` : ""}`, appId);
  return { ok: true };
}

export async function setInterviewStatus(interviewId: number, appId: number, status: string, feedback: string): Promise<boolean> {
  if (!["scheduled", "done", "cancelled", "no_show"].includes(status)) return false;
  const r = await exec("UPDATE sky_interviews SET status = ?, feedback = COALESCE(NULLIF(?, ''), feedback) WHERE id = ? AND application_id = ?", [status, feedback.slice(0, 1000), interviewId, appId]);
  return r.affectedRows > 0;
}

/* ── visibility helpers used by the queries ─────────────────────────────────────────────────────────────────────────────── */
/** SQL: the company-visible slice of an application row `a` joined to its job `j`. Company pages must always AND this in. */
export const COMPANY_SEES = "a.visible_to_company = 1";

export function whoLabel(who: string) {
  return who === "sky_hr" ? "Sky HR" : who === "company" ? "Company" : who === "candidate" ? "Candidate" : "Sky";
}
