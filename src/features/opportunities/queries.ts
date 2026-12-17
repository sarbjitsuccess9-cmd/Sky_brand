import "server-only";
import { one, query } from "@/lib/db";
import { memo } from "@/lib/memo";
import type { AppRow, JobRow } from "./core";
import { COMPANY_SEES } from "./core";
import { STAGES, type JobCard, type Stage } from "./types";

// Reads for Opportunities. Public reads are the same for everyone (memo, 30 s). Everything personal filters by who is asking:
//   company  → only its own postings AND only candidates with visible_to_company = 1
//   candidate → only their own applications (member id, or the guest token hash)
//   Sky HR   → all, narrowed by the person's scope (office / city / team) when they have one

const CARD = `j.id, j.slug, j.title, j.kind, j.category, j.summary, j.company_name, j.company_logo, j.owner_kind, j.location_mode, j.city, j.state,
  j.pay_min, j.pay_max, j.pay_period, j.show_pay, j.openings, j.experience_min, j.hire_mode, j.is_featured, j.posted_at, j.skills`;
const LIVE = "j.status = 'open' AND (j.apply_by IS NULL OR j.apply_by >= CURDATE())";

export function listOpenJobs(limit = 300): Promise<JobCard[]> {
  return memo(`opp:open:${limit}`, 30_000, () =>
    query<JobCard>(`SELECT ${CARD} FROM sky_opportunities j WHERE ${LIVE} ORDER BY j.is_featured DESC, (j.category = 'talent-pool') ASC, j.posted_at DESC, j.id DESC LIMIT ?`, [limit]).catch(() => []), ["sky_opportunities"]);
}
export function openJobSlugs(): Promise<{ slug: string; updated_at: string }[]> {
  return memo("opp:slugs", 60_000, () => query<{ slug: string; updated_at: string }>(`SELECT j.slug, j.updated_at FROM sky_opportunities j WHERE ${LIVE} AND j.category <> 'talent-pool'`).catch(() => []), ["sky_opportunities"]);
}

export type PublicJob = JobRow & { live: boolean };
export async function getPublicJob(slug: string): Promise<PublicJob | null> {
  return memo(`opp:job:${slug}`, 30_000, async () => {
    const j = await one<JobRow>("SELECT * FROM sky_opportunities WHERE slug = ? AND status IN ('open','paused','closed')", [slug]);
    if (!j) return null;
    const expired = j.apply_by ? new Date(`${j.apply_by}T23:59:59`).getTime() < Date.now() : false;
    return { ...j, live: j.status === "open" && !expired };
  }, ["sky_opportunities"]);
}
export function relatedJobs(j: Pick<JobRow, "id" | "category" | "city">): Promise<JobCard[]> {
  return memo(`opp:rel:${j.id}`, 60_000, () =>
    query<JobCard>(`SELECT ${CARD} FROM sky_opportunities j WHERE ${LIVE} AND j.id <> ? AND j.category <> 'talent-pool' ORDER BY (j.category = ?) DESC, (j.city = ?) DESC, j.posted_at DESC LIMIT 3`, [j.id, j.category, j.city ?? ""]).catch(() => []), ["sky_opportunities"]);
}

/* ── candidate side ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
export type CandidateApp = {
  id: number; stage: Stage; created_at: string; stage_changed_at: string; job: { id: number; slug: string; title: string; company_name: string; hire_mode: "sky" | "direct"; owner_kind: "sky" | "entrepreneur"; status: string };
  reject_reason: string | null; has_resume: boolean;
  events: { id: number; who: string; from_stage: string | null; to_stage: string | null; note: string | null; created_at: string }[];
  interviews: { id: number; round_kind: string; mode: string; scheduled_at: string; duration_min: number; where_or_link: string | null; interviewer: string | null; status: string }[];
  messages: { id: number; sender: string; sender_name: string | null; body: string; created_at: string }[];
  unread: number;
};

async function hydrate(apps: (AppRow & { j_slug: string; j_title: string; j_company: string; j_mode: "sky" | "direct"; j_owner: "sky" | "entrepreneur"; j_status: string })[]): Promise<CandidateApp[]> {
  const out: CandidateApp[] = [];
  for (const a of apps) {
    const [events, interviews, messages] = await Promise.all([
      query<CandidateApp["events"][number]>("SELECT id, who, from_stage, to_stage, note, created_at FROM sky_application_events WHERE application_id = ? AND to_candidate = 1 ORDER BY id DESC LIMIT 60", [a.id]),
      query<CandidateApp["interviews"][number]>("SELECT id, round_kind, mode, scheduled_at, duration_min, where_or_link, interviewer, status FROM sky_interviews WHERE application_id = ? ORDER BY scheduled_at DESC LIMIT 20", [a.id]),
      query<CandidateApp["messages"][number] & { read_by_candidate: number }>("SELECT id, sender, sender_name, body, created_at, read_by_candidate FROM sky_application_messages WHERE application_id = ? ORDER BY id LIMIT 200", [a.id]),
    ]);
    out.push({
      id: a.id, stage: a.stage, created_at: a.created_at, stage_changed_at: a.stage_changed_at, reject_reason: a.reject_reason, has_resume: !!a.resume_path,
      job: { id: a.job_id, slug: a.j_slug, title: a.j_title, company_name: a.j_company, hire_mode: a.j_mode, owner_kind: a.j_owner, status: a.j_status },
      events, interviews, messages: messages.map(({ read_by_candidate: _r, ...m }) => m), unread: messages.filter((m) => m.sender !== "candidate" && !m.read_by_candidate).length,
    });
  }
  return out;
}
const APP_SQL = `SELECT a.*, j.slug AS j_slug, j.title AS j_title, j.company_name AS j_company, j.hire_mode AS j_mode, j.owner_kind AS j_owner, j.status AS j_status
  FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id`;

export const applicationsForMember = (role: string, id: number) => query<never>(`${APP_SQL} WHERE a.applicant_role = ? AND a.applicant_id = ? ORDER BY a.id DESC LIMIT 50`, [role, id]).then((r) => hydrate(r as never));
export const applicationsForGuest = (hash: string) => query<never>(`${APP_SQL} WHERE a.token_hash = ? AND a.applicant_role IS NULL ORDER BY a.id DESC LIMIT 50`, [hash]).then((r) => hydrate(r as never));
export async function markCandidateRead(appIds: number[]) {
  if (!appIds.length) return;
  const { exec } = await import("@/lib/db");
  await exec(`UPDATE sky_application_messages SET read_by_candidate = 1 WHERE sender <> 'candidate' AND read_by_candidate = 0 AND application_id IN (${appIds.map(() => "?").join(",")})`, appIds);
}
export async function unreadCandidateMessages(role: string, id: number): Promise<number> {
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_application_messages m JOIN sky_job_applications a ON a.id = m.application_id
     WHERE a.applicant_role = ? AND a.applicant_id = ? AND m.sender <> 'candidate' AND m.read_by_candidate = 0`, [role, id]).catch(() => null);
  return Number(r?.n ?? 0);
}
export async function existingApplication(jobId: number, email: string) {
  return one<{ id: number; applicant_role: string | null }>("SELECT id, applicant_role FROM sky_job_applications WHERE job_id = ? AND email = ?", [jobId, email.toLowerCase()]);
}

/* ── company side (Engine) ──────────────────────────────────────────────────────────────────────────────────────────────── */
export type MyJob = JobRow & { total: number; by_stage: Record<string, number>; new_count: number };
export async function myJobs(uid: number): Promise<MyJob[]> {
  const jobs = await query<JobRow>("SELECT * FROM sky_opportunities WHERE owner_kind = 'entrepreneur' AND owner_id = ? ORDER BY FIELD(status,'open','pending','paused','draft','closed','rejected'), id DESC LIMIT 100", [uid]);
  if (!jobs.length) return [];
  const rows = await query<{ job_id: number; stage: string; n: number; fresh: number }>(
    `SELECT a.job_id, a.stage, COUNT(*) AS n, SUM(a.stage_changed_at > NOW() - INTERVAL 3 DAY AND a.stage IN ('applied','shortlisted')) AS fresh
     FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id
     WHERE j.owner_kind = 'entrepreneur' AND j.owner_id = ? AND ${COMPANY_SEES} GROUP BY a.job_id, a.stage`, [uid]);
  return jobs.map((j) => {
    const mine = rows.filter((r) => r.job_id === j.id);
    return { ...j, total: mine.reduce((s, r) => s + Number(r.n), 0), by_stage: Object.fromEntries(mine.map((r) => [r.stage, Number(r.n)])), new_count: mine.reduce((s, r) => s + Number(r.fresh ?? 0), 0) };
  });
}
export const myJob = (uid: number, id: number) => one<JobRow>("SELECT * FROM sky_opportunities WHERE id = ? AND owner_kind = 'entrepreneur' AND owner_id = ?", [id, uid]);

export type PipelineCard = { id: number; name: string; city: string | null; headline: string | null; stage: Stage; experience_years: number | null; company_score: number | null; sky_score: number | null; stage_changed_at: string; created_at: string; shared_at: string | null; next_interview: string | null; reject_reason: string | null };
export function pipelineFor(uid: number, jobId: number): Promise<PipelineCard[]> {
  return query<PipelineCard>(
    `SELECT a.id, a.name, a.city, a.headline, a.stage, a.experience_years, a.company_score, a.sky_score, a.stage_changed_at, a.created_at, a.shared_at, a.reject_reason,
       (SELECT MIN(i.scheduled_at) FROM sky_interviews i WHERE i.application_id = a.id AND i.status = 'scheduled' AND i.scheduled_at >= NOW()) AS next_interview
     FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id
     WHERE j.id = ? AND j.owner_kind = 'entrepreneur' AND j.owner_id = ? AND ${COMPANY_SEES} ORDER BY a.stage_changed_at DESC LIMIT 500`, [jobId, uid]);
}

export type CandidateDetail = {
  app: AppRow; job: JobRow;
  events: { id: number; who: string; from_stage: string | null; to_stage: string | null; note: string | null; created_at: string }[];
  notes: { id: number; scope: string; author_name: string | null; body: string; score: number | null; created_at: string }[];
  messages: { id: number; sender: string; sender_name: string | null; body: string; created_at: string }[];
  interviews: { id: number; round_kind: string; mode: string; scheduled_at: string; duration_min: number; where_or_link: string | null; interviewer: string | null; status: string; feedback: string | null; set_by: string }[];
};
async function detailParts(app: AppRow, job: JobRow, side: "company" | "sky"): Promise<CandidateDetail> {
  const company = side === "company";
  const [events, notes, messages, interviews] = await Promise.all([
    query<CandidateDetail["events"][number]>(`SELECT id, who, from_stage, to_stage, note, created_at FROM sky_application_events WHERE application_id = ? ${company ? "AND to_company = 1" : ""} ORDER BY id DESC LIMIT 100`, [app.id]),
    query<CandidateDetail["notes"][number]>("SELECT id, scope, author_name, body, score, created_at FROM sky_application_notes WHERE application_id = ? AND scope = ? ORDER BY id DESC LIMIT 100", [app.id, company ? "company" : "sky"]),
    // The company reads the conversation only from the moment the candidate was handed over; Sky HR reads all of it.
    query<CandidateDetail["messages"][number]>(`SELECT id, sender, sender_name, body, created_at FROM sky_application_messages WHERE application_id = ? ${company && app.shared_at ? "AND created_at >= ?" : ""} ORDER BY id LIMIT 300`, company && app.shared_at ? [app.id, app.shared_at] : [app.id]),
    query<CandidateDetail["interviews"][number]>("SELECT id, round_kind, mode, scheduled_at, duration_min, where_or_link, interviewer, status, feedback, set_by FROM sky_interviews WHERE application_id = ? ORDER BY scheduled_at DESC LIMIT 30", [app.id]),
  ]);
  return { app, job, events, notes, messages, interviews };
}
/** A company opens a candidate: its own posting, candidate already handed over. Anything else is "not found". */
export async function companyCandidate(uid: number, jobId: number, appId: number): Promise<CandidateDetail | null> {
  const app = await one<AppRow>(`SELECT a.* FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE a.id = ? AND j.id = ? AND j.owner_kind = 'entrepreneur' AND j.owner_id = ? AND ${COMPANY_SEES}`, [appId, jobId, uid]);
  if (!app) return null;
  const job = await one<JobRow>("SELECT * FROM sky_opportunities WHERE id = ?", [jobId]);
  return job ? detailParts(app, job, "company") : null;
}

/* ── Sky HR desk ────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export type Scope = { cities: string[]; teamIds: number[]; officeIds: number[] };
export async function scopeFor(uid: number, unrestricted: boolean): Promise<Scope | null> {
  if (unrestricted) return null;
  const rows = await query<{ scope_kind: string; scope_value: string }>("SELECT scope_kind, scope_value FROM sky_staff_scopes WHERE user_id = ?", [uid]).catch(() => []);
  if (!rows.length) return null;
  const officeIds = rows.filter((r) => r.scope_kind === "office").map((r) => Number(r.scope_value)).filter(Boolean);
  const cities = rows.filter((r) => r.scope_kind === "city").map((r) => r.scope_value.toLowerCase());
  if (officeIds.length) {
    const oc = await query<{ city: string | null }>(`SELECT city FROM sky_offices WHERE id IN (${officeIds.map(() => "?").join(",")})`, officeIds).catch(() => []);
    for (const o of oc) if (o.city) cities.push(o.city.toLowerCase());
  }
  return { cities: [...new Set(cities)], teamIds: rows.filter((r) => r.scope_kind === "team").map((r) => Number(r.scope_value)).filter(Boolean), officeIds };
}
/** SQL narrowing (on alias a = application, j = job) for a person with a scope; remote postings are open to every city scope. */
export function scopeSql(scope: Scope | null, uid: number): { sql: string; params: unknown[] } {
  if (!scope) return { sql: "", params: [] };
  const parts: string[] = [];
  const params: unknown[] = [];
  if (scope.cities.length) {
    parts.push(`(j.location_mode = 'remote' OR LOWER(COALESCE(j.city,'')) IN (${scope.cities.map(() => "?").join(",")}))`);
    params.push(...scope.cities);
  }
  if (scope.teamIds.length) {
    parts.push(`(a.hr_owner IS NULL OR a.hr_owner = ? OR a.hr_owner IN (SELECT user_id FROM sky_staff_scopes WHERE scope_kind = 'team' AND scope_value IN (${scope.teamIds.map(() => "?").join(",")})))`);
    params.push(uid, ...scope.teamIds.map(String));
  }
  return parts.length ? { sql: ` AND ${parts.join(" AND ")}`, params } : { sql: "", params: [] };
}

export type DeskRow = {
  id: number; name: string; email: string; city: string | null; stage: Stage; stage_changed_at: string; created_at: string; hr_owner: number | null; hr_name: string | null;
  sky_score: number | null; job_id: number; job_title: string; company_name: string; hire_mode: string; owner_kind: string; shared_at: string | null; waiting_hours: number;
};
export type DeskFilter = { tab: "queue" | "mine" | "all" | "direct" | "closed"; q?: string; stage?: string; jobId?: number };
export async function deskList(filter: DeskFilter, uid: number, scope: Scope | null, limit = 100): Promise<DeskRow[]> {
  const where: string[] = [];
  const p: unknown[] = [];
  if (filter.tab === "queue") where.push("(j.hire_mode = 'sky' OR j.owner_kind = 'sky') AND a.stage IN ('applied','sky_screening') AND a.hr_owner IS NULL");
  else if (filter.tab === "mine") { where.push("a.hr_owner = ? AND a.stage NOT IN ('hired','rejected','withdrawn')"); p.push(uid); }
  else if (filter.tab === "direct") where.push("j.hire_mode = 'direct' AND j.owner_kind = 'entrepreneur'");
  else if (filter.tab === "closed") where.push("a.stage IN ('hired','rejected','withdrawn')");
  if (filter.stage && (STAGES as readonly string[]).includes(filter.stage)) { where.push("a.stage = ?"); p.push(filter.stage); }
  if (filter.jobId) { where.push("a.job_id = ?"); p.push(filter.jobId); }
  if (filter.q) { where.push("(a.name LIKE ? OR a.email LIKE ? OR j.title LIKE ? OR j.company_name LIKE ?)"); const like = `%${filter.q}%`; p.push(like, like, like, like); }
  const sc = scopeSql(scope, uid);
  return query<DeskRow>(
    `SELECT a.id, a.name, a.email, a.city, a.stage, a.stage_changed_at, a.created_at, a.hr_owner, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS hr_name, a.sky_score, a.job_id, j.title AS job_title,
       j.company_name, j.hire_mode, j.owner_kind, a.shared_at, TIMESTAMPDIFF(HOUR, a.stage_changed_at, NOW()) AS waiting_hours
     FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id LEFT JOIN users u ON u.id = a.hr_owner
     WHERE ${where.length ? where.join(" AND ") : "1=1"}${sc.sql} ORDER BY a.stage_changed_at ASC LIMIT ?`, [...p, ...sc.params, limit]);
}
export async function deskCounts(uid: number, scope: Scope | null) {
  const sc = scopeSql(scope, uid);
  const r = await one<{ queue: number; mine: number; direct: number; open_jobs: number }>(
    `SELECT SUM(a.id IS NOT NULL AND (j.hire_mode = 'sky' OR j.owner_kind = 'sky') AND a.stage IN ('applied','sky_screening') AND a.hr_owner IS NULL) AS queue,
       SUM(a.hr_owner = ? AND a.stage NOT IN ('hired','rejected','withdrawn')) AS mine,
       SUM(j.hire_mode = 'direct' AND j.owner_kind = 'entrepreneur') AS direct,
       0 AS open_jobs
     FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE 1=1${sc.sql}`, [uid, ...sc.params]);
  const pend = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_opportunities WHERE status = 'pending'");
  return { queue: Number(r?.queue ?? 0), mine: Number(r?.mine ?? 0), direct: Number(r?.direct ?? 0), pendingPosts: Number(pend?.n ?? 0) };
}

export async function skyCandidate(appId: number, scope: Scope | null, uid: number): Promise<CandidateDetail | null> {
  const sc = scopeSql(scope, uid);
  const app = await one<AppRow>(`SELECT a.* FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE a.id = ?${sc.sql}`, [appId, ...sc.params]);
  if (!app) return null;
  const job = await one<JobRow>("SELECT * FROM sky_opportunities WHERE id = ?", [app.job_id]);
  return job ? detailParts(app, job, "sky") : null;
}

export type AdminJobRow = JobRow & { applicants: number; screening: number };
export async function adminJobs(status: string | undefined, q: string | undefined): Promise<AdminJobRow[]> {
  const where: string[] = [];
  const p: unknown[] = [];
  if (status && status !== "all") { where.push("j.status = ?"); p.push(status); }
  if (q) { where.push("(j.title LIKE ? OR j.company_name LIKE ?)"); p.push(`%${q}%`, `%${q}%`); }
  return query<AdminJobRow>(
    `SELECT j.*, (SELECT COUNT(*) FROM sky_job_applications a WHERE a.job_id = j.id) AS applicants,
       (SELECT COUNT(*) FROM sky_job_applications a WHERE a.job_id = j.id AND a.stage IN ('applied','sky_screening')) AS screening
     FROM sky_opportunities j ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY FIELD(j.status,'pending','open','paused','draft','closed','rejected'), j.id DESC LIMIT 200`, p);
}

export async function hrStaff(): Promise<{ id: number; name: string }[]> {
  return query<{ id: number; name: string }>(
    `SELECT DISTINCT u.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name FROM sky_staff_profiles p JOIN users u ON u.id = p.user_id
     LEFT JOIN sky_admin_roles r ON r.id = p.role_id LEFT JOIN sky_admin_role_perms rp ON rp.role_id = p.role_id AND rp.module = 'hiring' AND rp.can_edit = 1
     WHERE p.status = 'active' AND (p.is_owner = 1 OR r.is_all = 1 OR rp.role_id IS NOT NULL) ORDER BY name LIMIT 100`).catch(() => []);
}

export type HiringReport = {
  funnel: { stage: string; n: number }[]; ever: { applied: number; screened: number; shortlisted: number; hired: number; rejected: number };
  avgScreenHours: number | null; avgHireDays: number | null; slaBreaches: number;
  byHr: { name: string; handled: number; shortlisted: number }[]; byCompany: { company: string; jobs: number; applicants: number; hired: number }[]; days: number;
};
export async function hiringReport(days = 90): Promise<HiringReport> {
  const [funnel, ever, screen, hire, sla, byHr, byCompany] = await Promise.all([
    query<{ stage: string; n: number }>("SELECT a.stage, COUNT(*) AS n FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE a.created_at >= NOW() - INTERVAL ? DAY AND (j.hire_mode = 'sky' OR j.owner_kind = 'sky') GROUP BY a.stage", [days]),
    one<{ applied: number; screened: number; shortlisted: number; hired: number; rejected: number }>(
      `SELECT COUNT(*) AS applied,
         SUM(EXISTS(SELECT 1 FROM sky_application_events e WHERE e.application_id = a.id AND e.to_stage IN ('sky_screening','shortlisted','company_hr','interview','offer','hired'))) AS screened,
         SUM(EXISTS(SELECT 1 FROM sky_application_events e WHERE e.application_id = a.id AND e.to_stage IN ('shortlisted','company_hr','interview','offer','hired'))) AS shortlisted,
         SUM(a.stage = 'hired') AS hired, SUM(a.stage = 'rejected') AS rejected
       FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE a.created_at >= NOW() - INTERVAL ? DAY AND (j.hire_mode = 'sky' OR j.owner_kind = 'sky')`, [days]),
    one<{ h: number | null }>(
      `SELECT AVG(TIMESTAMPDIFF(MINUTE, a.created_at, e.first_at)) / 60 AS h FROM sky_job_applications a
       JOIN (SELECT application_id, MIN(created_at) AS first_at FROM sky_application_events WHERE who = 'sky_hr' AND to_stage IS NOT NULL GROUP BY application_id) e ON e.application_id = a.id
       JOIN sky_opportunities j ON j.id = a.job_id WHERE a.created_at >= NOW() - INTERVAL ? DAY AND (j.hire_mode = 'sky' OR j.owner_kind = 'sky')`, [days]),
    one<{ d: number | null }>("SELECT AVG(TIMESTAMPDIFF(HOUR, a.created_at, a.hired_at)) / 24 AS d FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE a.stage = 'hired' AND a.hired_at IS NOT NULL AND a.created_at >= NOW() - INTERVAL ? DAY AND (j.hire_mode = 'sky' OR j.owner_kind = 'sky')", [days]),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_job_applications a JOIN sky_opportunities j ON j.id = a.job_id WHERE a.stage IN ('applied','sky_screening') AND (j.hire_mode = 'sky' OR j.owner_kind = 'sky') AND a.stage_changed_at < NOW() - INTERVAL 48 HOUR"),
    query<{ name: string; handled: number; shortlisted: number }>(
      `SELECT TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, COUNT(DISTINCT e.application_id) AS handled, COUNT(DISTINCT CASE WHEN e.to_stage = 'shortlisted' THEN e.application_id END) AS shortlisted
       FROM sky_application_events e JOIN users u ON u.id = e.actor_id WHERE e.who = 'sky_hr' AND e.to_stage IS NOT NULL AND e.created_at >= NOW() - INTERVAL ? DAY GROUP BY e.actor_id, u.firstname, u.lastname ORDER BY handled DESC LIMIT 15`, [days]),
    query<{ company: string; jobs: number; applicants: number; hired: number }>(
      `SELECT j.company_name AS company, COUNT(DISTINCT j.id) AS jobs, COUNT(a.id) AS applicants, SUM(a.stage = 'hired') AS hired
       FROM sky_opportunities j LEFT JOIN sky_job_applications a ON a.job_id = j.id WHERE (j.hire_mode = 'sky' OR j.owner_kind = 'sky') GROUP BY j.company_name ORDER BY applicants DESC LIMIT 15`),
  ]);
  const num = (v: unknown) => Number(v ?? 0);
  return {
    days, funnel: funnel.map((f) => ({ stage: f.stage, n: num(f.n) })),
    ever: { applied: num(ever?.applied), screened: num(ever?.screened), shortlisted: num(ever?.shortlisted), hired: num(ever?.hired), rejected: num(ever?.rejected) },
    avgScreenHours: screen?.h == null ? null : Math.round(Number(screen.h) * 10) / 10, avgHireDays: hire?.d == null ? null : Math.round(Number(hire.d) * 10) / 10,
    slaBreaches: num(sla?.n), byHr: byHr.map((r) => ({ ...r, handled: num(r.handled), shortlisted: num(r.shortlisted) })), byCompany: byCompany.map((r) => ({ ...r, jobs: num(r.jobs), applicants: num(r.applicants), hired: num(r.hired) })),
  };
}
