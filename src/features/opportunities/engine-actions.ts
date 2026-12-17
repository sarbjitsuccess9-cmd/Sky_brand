"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { getEngine } from "@/features/engine/shared/context";
import { addNote, canUseSkyScreening, livePostCount, moderationOn, moveStage, postLimit, postMessage, scheduleInterview, setInterviewStatus, tellHr, uniqueSlug } from "./core";
import { parseJob } from "./parse";
import { companyCandidate, myJob } from "./queries";
import { STAGES, type ActionState, type Stage } from "./types";

// Engine side of hiring. Every action starts from getEngine() (the signed-in entrepreneur) and re-checks ownership in SQL;
// a candidate is only reachable once Sky HR has handed them over (or the posting is "Direct").
const fail = (error: string): ActionState => ({ ok: false, error, at: Date.now() });
const ok = (message: string, id?: number): ActionState => ({ ok: true, message, id, at: Date.now() });
const refresh = () => {
  revalidatePath("/engine/hiring", "layout");
  revalidatePath("/opportunities");
  revalidatePath("/opportunities/[slug]", "page");
};
const REVIEWED = ["title", "description", "requirements", "perks", "summary"] as const;

export async function saveJobAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const id = Number(field(fd, "id")) || 0;
  const parsed = parseJob(fd);
  if (!parsed.ok) return fail(parsed.error);
  const v = parsed.v;
  const wantsSky = v.hire_mode === "sky";
  if (wantsSky && !(await canUseSkyScreening(me.subscription_plan))) return fail("Screening by Sky HR comes with the Ignite plan and above. Choose “Direct” or upgrade your plan.");
  const publish = field(fd, "intent") === "publish";
  const existing = id ? await myJob(me.id, id) : null;
  if (id && !existing) return fail("Posting not found.");
  if (existing && ["closed", "rejected"].includes(existing.status) && publish) return fail("Closed postings can't be republished. Create a new one.");

  // Live postings cap (pending + open + paused) comes from the plan.
  const goesLive = publish && (!existing || !["pending", "open", "paused"].includes(existing.status));
  if (goesLive) {
    const [n, limit] = await Promise.all([livePostCount(me.id), postLimit(me.subscription_plan)]);
    if (n >= limit) return fail(`Your plan allows ${limit} live posting${limit === 1 ? "" : "s"} at a time and you have ${n}. Close one or upgrade your plan.`);
  }
  const moderated = await moderationOn();
  const company = (me.business_name || me.name).slice(0, 160);

  let status = existing?.status ?? "draft";
  let note: string | null = existing?.review_note ?? null;
  if (publish) { status = moderated ? "pending" : "open"; note = null; }
  else if (existing?.status === "open" && moderated && REVIEWED.some((k) => (existing[k] ?? "") !== (v[k] ?? ""))) { status = "pending"; note = "Edited. Sky will re-check the new text before it shows again."; }

  if (!existing) {
    const slug = await uniqueSlug(v.title);
    const r = await exec(
      `INSERT INTO sky_opportunities (slug, owner_kind, owner_id, company_name, company_logo, company_site, title, kind, category, summary, description, requirements, perks, skills, location_mode, city, state, country_code,
         pay_min, pay_max, pay_period, show_pay, openings, experience_min, hire_mode, status, review_note, apply_by, posted_at, created_by_role, created_by)
       VALUES (?, 'entrepreneur', ?, ?, ?, ?, ?,?,?,?,?,?,?,?,?,?,?, 'IN', ?,?,?,?,?,?,?,?,?,?, ?, 'entrepreneur', ?)`,
      [slug, me.id, company, me.profile_image || null, null, v.title, v.kind, v.category, v.summary, v.description, v.requirements, v.perks, v.skills, v.location_mode, v.city, v.state,
        v.pay_min, v.pay_max, v.pay_period, v.show_pay, v.openings, v.experience_min, v.hire_mode, status, note, v.apply_by, status === "open" ? new Date() : null, me.id],
    );
    if (status === "pending") await tellHr(`Posting to review: ${v.title}`, `${company} submitted a role for approval.`, `/admin/hiring?tab=jobs&status=pending`);
    refresh();
    redirect(`/engine/hiring/${r.insertId}?${status === "draft" ? "saved=1" : status === "pending" ? "review=1" : "live=1"}`);
  }
  await exec(
    `UPDATE sky_opportunities SET title=?, kind=?, category=?, summary=?, description=?, requirements=?, perks=?, skills=?, location_mode=?, city=?, state=?, pay_min=?, pay_max=?, pay_period=?, show_pay=?,
       openings=?, experience_min=?, hire_mode=?, apply_by=?, status=?, review_note=?, posted_at = IF(? = 'open' AND posted_at IS NULL, NOW(), posted_at), company_name=?, company_logo=? WHERE id = ? AND owner_kind = 'entrepreneur' AND owner_id = ?`,
    [v.title, v.kind, v.category, v.summary, v.description, v.requirements, v.perks, v.skills, v.location_mode, v.city, v.state, v.pay_min, v.pay_max, v.pay_period, v.show_pay, v.openings, v.experience_min,
      // the screening mode is fixed once candidates exist (switching would expose or hide people retroactively)
      (await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_job_applications WHERE job_id = ?", [id]))?.n ? existing.hire_mode : v.hire_mode, v.apply_by, status, note, status, company, me.profile_image || existing.company_logo, id, me.id],
  );
  if (status === "pending" && existing.status !== "pending") await tellHr(`Posting to review: ${v.title}`, `${company} ${publish ? "submitted a role" : "edited a live role"} for approval.`, `/admin/hiring?tab=jobs&status=pending`);
  refresh();
  return ok(status === "pending" ? "Saved. Sky will review it shortly, then it goes live." : status === "open" ? (publish ? "Your posting is live." : "Saved.") : "Draft saved.", id);
}

export async function setJobStatusAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const id = Number(field(fd, "id"));
  const to = field(fd, "to");
  const job = await myJob(me.id, id);
  if (!job) return fail("Posting not found.");
  const allowed: Record<string, string[]> = { open: ["paused", "closed"], paused: ["open", "closed"], pending: ["draft", "closed"], draft: ["closed"], closed: [], rejected: ["draft"] };
  if (!(allowed[job.status] ?? []).includes(to)) return fail("That change isn't available for this posting.");
  if (to === "open" && job.status === "paused") {
    // resuming a paused posting that was approved before needs no new review
  }
  await exec("UPDATE sky_opportunities SET status = ? WHERE id = ? AND owner_kind = 'entrepreneur' AND owner_id = ?", [to, id, me.id]);
  refresh();
  return ok(to === "paused" ? "Paused. It no longer shows on Opportunities." : to === "open" ? "Live again." : to === "closed" ? "Closed. Candidates in the pipeline stay available." : "Moved back to drafts.");
}

async function mine(uid: number, jobId: number, appId: number) {
  const d = await companyCandidate(uid, jobId, appId);
  return d;
}

export async function moveCandidateAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const jobId = Number(field(fd, "job_id"));
  const appId = Number(field(fd, "app_id"));
  const to = field(fd, "to") as Stage;
  if (!(STAGES as readonly string[]).includes(to)) return fail("Choose a stage.");
  if (!(await mine(me.id, jobId, appId))) return fail("Candidate not found.");
  const r = await moveStage(appId, to, { kind: "company", uid: me.id, name: me.business_name || me.name }, { note: field(fd, "note") });
  refresh();
  return r.ok ? ok(r.closedJob ? `${r.message} All openings are filled, so the posting was closed.` : r.message) : fail(r.error);
}

export async function companyNoteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const appId = Number(field(fd, "app_id"));
  if (!(await mine(me.id, Number(field(fd, "job_id")), appId))) return fail("Candidate not found.");
  const score = field(fd, "score") ? Number(field(fd, "score")) : null;
  const r = await addNote(appId, "company", { kind: "company", uid: me.id, name: me.name }, field(fd, "body"), score);
  refresh();
  return r.ok ? ok("Note saved. Only your team sees it.") : fail(r.error);
}

export async function companyMessageAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const appId = Number(field(fd, "app_id"));
  if (!(await mine(me.id, Number(field(fd, "job_id")), appId))) return fail("Candidate not found.");
  const r = await postMessage(appId, { kind: "company", uid: me.id, name: me.business_name || me.name }, field(fd, "body"));
  refresh();
  return r.ok ? ok("Message sent to the candidate.") : fail(r.error);
}

export async function companyInterviewAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const appId = Number(field(fd, "app_id"));
  if (!(await mine(me.id, Number(field(fd, "job_id")), appId))) return fail("Candidate not found.");
  const r = await scheduleInterview(appId, { kind: "company", uid: me.id, name: me.name }, {
    round: field(fd, "round"), mode: field(fd, "mode"), at: field(fd, "at"), minutes: Number(field(fd, "minutes")) || 30, where: field(fd, "where"), interviewer: field(fd, "interviewer"),
  });
  refresh();
  return r.ok ? ok("Interview scheduled. The candidate has been told.") : fail(r.error);
}

export async function companyInterviewStatusAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { me } = await getEngine();
  const appId = Number(field(fd, "app_id"));
  if (!(await mine(me.id, Number(field(fd, "job_id")), appId))) return fail("Candidate not found.");
  const done = await setInterviewStatus(Number(field(fd, "iv_id")), appId, field(fd, "status"), field(fd, "feedback"));
  refresh();
  return done ? ok("Interview updated.") : fail("Interview not found.");
}

