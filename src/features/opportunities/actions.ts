"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { env } from "@/lib/env";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { field } from "@/lib/utils";
import { sendMail } from "@/features/auth/mail";
import { addEvent, getJob, newToken, postMessage, sha256, tellCompany, tellHr, withdrawApplication } from "./core";
import { ResumeError, saveResume, removeResume } from "./files";
import { existingApplication } from "./queries";
import type { ActionState } from "./types";

// Public + candidate actions: apply (member or guest), withdraw, reply to a message, get a fresh private status link.
const HOUR = 3_600_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const fail = (error: string): ActionState => ({ ok: false, error, at: Date.now() });
const clip = (s: string, n: number) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const URLISH = /^https?:\/\/[^\s]{3,240}$/i;

/** Who is asking: a signed-in member (never staff), or a guest holding a private token. */
async function me() {
  const s = await getSession();
  return s && s.role !== "admin" ? { role: s.role as string, id: s.uid, name: s.name, email: s.email } : null;
}

export async function applyAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (field(fd, "website")) return { ok: true, message: "Thanks!", at: Date.now() }; // honeypot: bots fill the hidden field
  const ip = await clientIp();
  if (!(await allowShared(`apply:ip:${ip}`, 10, HOUR))) return fail("You've sent a lot of applications in a short time. Please try again in an hour.");
  const jobId = Number(field(fd, "job_id"));
  const job = jobId ? await getJob(jobId) : null;
  if (!job || job.status !== "open" || (job.apply_by && new Date(`${job.apply_by}T23:59:59`).getTime() < Date.now())) return fail("This role is no longer taking applications.");

  const member = await me();
  const name = clip(field(fd, "name"), 120);
  const email = clip(field(fd, "email"), 160).toLowerCase();
  const phone = clip(field(fd, "phone"), 30).replace(/[^\d+\-\s()]/g, "");
  const city = clip(field(fd, "city"), 80);
  const headline = clip(field(fd, "headline"), 160);
  const cover = clip(field(fd, "cover_note"), 3000);
  const portfolio = clip(field(fd, "portfolio_url"), 240);
  const expected = clip(field(fd, "expected_pay"), 60);
  const exp = field(fd, "experience_years") ? Number(field(fd, "experience_years")) : null;
  const notice = field(fd, "notice_days") ? Number(field(fd, "notice_days")) : null;
  if (name.length < 2) return fail("Add your full name.");
  if (!EMAIL.test(email)) return fail("That e-mail doesn't look right.");
  if (phone && phone.replace(/\D/g, "").length < 8) return fail("That phone number looks too short.");
  if (portfolio && !URLISH.test(portfolio)) return fail("The portfolio link must start with https://");
  if (exp != null && (!Number.isFinite(exp) || exp < 0 || exp > 60)) return fail("Years of experience must be between 0 and 60.");
  if (notice != null && (!Number.isFinite(notice) || notice < 0 || notice > 365)) return fail("Notice period must be 0 to 365 days.");
  if (!fd.get("consent")) return fail("Please tick the box to let us share your details with the hiring team.");
  const file = fd.get("resume");
  const hasFile = file instanceof File && file.size > 0;
  if (!hasFile && cover.length < 30 && !portfolio) return fail("Attach your CV, add a portfolio link, or write a few lines about yourself (at least 30 characters).");
  if (!(await allowShared(`apply:email:${email}`, 6, 24 * HOUR))) return fail("Too many applications from this e-mail today. Please try again tomorrow.");

  const dup = await existingApplication(job.id, email);
  if (dup) return fail(dup.applicant_role ? "You have already applied for this role. Open My applications to follow it." : "You have already applied for this role with this e-mail. Use the private link we sent you, or request a new one on the status page.");
  if (member && (await one("SELECT id FROM sky_job_applications WHERE job_id = ? AND applicant_role = ? AND applicant_id = ?", [job.id, member.role, member.id]))) return fail("You have already applied for this role. Open My applications to follow it.");

  let saved: Awaited<ReturnType<typeof saveResume>> = null;
  try {
    saved = hasFile ? await saveResume(file as File, job.id) : null;
  } catch (e) {
    return fail(e instanceof ResumeError ? e.message : "We couldn't read that file. Try a PDF.");
  }

  // "Hire through Sky" → Sky HR sees the candidate first. Direct (and nothing Sky screens) → the company sees them at once.
  const direct = job.hire_mode === "direct" && job.owner_kind === "entrepreneur";
  const token = member ? null : newToken();
  let id: number;
  try {
    const r = await exec(
      `INSERT INTO sky_job_applications (job_id, applicant_role, applicant_id, token_hash, name, email, phone, city, headline, cover_note, experience_years, expected_pay, notice_days, portfolio_url,
         resume_path, resume_name, resume_mime, resume_size, stage, visible_to_company, shared_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'applied',?,?)`,
      [job.id, member?.role ?? null, member?.id ?? null, token ? sha256(token) : null, name, email, phone || null, city || null, headline || null, cover || null, exp, expected || null, notice, portfolio || null,
        saved?.path ?? null, saved?.name ?? null, saved?.mime ?? null, saved?.size ?? null, direct ? 1 : 0, direct ? new Date() : null],
    );
    id = r.insertId;
  } catch (e) {
    await removeResume(saved?.path);
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") return fail("You have already applied for this role.");
    throw e;
  }
  if (token) await exec("UPDATE sky_job_applications SET token_hash = ? WHERE email = ? AND applicant_role IS NULL", [sha256(token), email]); // one private link covers all of a guest's applications
  await addEvent(id, { who: "candidate", to: "applied", note: "Application received", toCompany: direct });

  if (direct) await tellCompany(job, `New applicant for ${job.title}`, `${name} applied. Open the pipeline to review.`, `/engine/hiring/${job.id}/a/${id}`);
  else await tellHr(`New application: ${job.title}`, `${name} applied to ${job.company_name}. Waiting for Sky HR screening.`, `/admin/hiring/applications/${id}`);
  const first = name.split(" ")[0] || "there";
  const link = token ? `${env.appUrl}/opportunities/track/${token}` : `${env.appUrl}/opportunities/mine`;
  await sendMail({
    to: email,
    subject: `We got your application for ${job.title}`,
    text: `Hi ${first},\n\nThanks for applying for ${job.title} at ${job.company_name}. ${job.hire_mode === "sky" ? "Sky HR will review it first." : "The hiring team will review it."}\n\nFollow your application, message the team and see interview times here:\n${link}\n${token ? "\nThis link is private to you. Keep it safe.\n" : ""}`,
  });
  revalidatePath("/opportunities/mine");
  return { ok: true, id, token: token ?? undefined, message: "Application sent.", at: Date.now() };
}

/** Candidate identity for follow-up actions: signed-in member, or the guest's private token. */
async function owns(appId: number, token: string) {
  const m = await me();
  const app = await one<{ id: number; job_id: number; applicant_role: string | null; applicant_id: number | null; token_hash: string | null; name: string }>("SELECT id, job_id, applicant_role, applicant_id, token_hash, name FROM sky_job_applications WHERE id = ?", [appId]);
  if (!app) return null;
  if (m && app.applicant_role === m.role && app.applicant_id === m.id) return { app, m, guestHash: null as string | null };
  if (token && app.applicant_role === null && app.token_hash && app.token_hash === sha256(token)) return { app, m: null, guestHash: app.token_hash };
  return null;
}

export async function withdrawAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owns(Number(field(fd, "app_id")), field(fd, "t"));
  if (!o) return fail("Application not found.");
  const r = await withdrawApplication(o.app.id, { role: o.m?.role ?? null, id: o.m?.id ?? null, guestHash: o.guestHash });
  revalidatePath("/opportunities/mine");
  return r.ok ? { ok: true, message: r.message, at: Date.now() } : fail(r.error);
}

export async function candidateMessageAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const ip = await clientIp();
  if (!(await allowShared(`apply:msg:${ip}`, 30, HOUR))) return fail("Slow down a little, then try again.");
  const o = await owns(Number(field(fd, "app_id")), field(fd, "t"));
  if (!o) return fail("Application not found.");
  const r = await postMessage(o.app.id, { kind: "candidate", uid: o.m?.id ?? 0, name: o.app.name }, field(fd, "body"));
  revalidatePath("/opportunities/mine");
  return r.ok ? { ok: true, message: "Message sent.", at: Date.now() } : fail(r.error);
}

/** "Send me my link": always answers the same, so nobody can probe which e-mails have applied. */
export async function requestTrackLinkAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const ip = await clientIp();
  const email = clip(field(fd, "email"), 160).toLowerCase();
  const generic: ActionState = { ok: true, message: "If that e-mail has applied as a guest, a fresh private link is on its way.", at: Date.now() };
  if (!EMAIL.test(email)) return fail("Enter the e-mail you applied with.");
  if (!(await allowShared(`track:ip:${ip}`, 6, HOUR)) || !(await allowShared(`track:email:${email}`, 3, HOUR))) return generic;
  const has = await one<{ id: number }>("SELECT id FROM sky_job_applications WHERE email = ? AND applicant_role IS NULL LIMIT 1", [email]);
  if (!has) return generic;
  const token = newToken();
  await exec("UPDATE sky_job_applications SET token_hash = ? WHERE email = ? AND applicant_role IS NULL", [sha256(token), email]);
  await sendMail({ to: email, subject: "Your private link to follow your applications", text: `Here is your private link (it replaces any older one):\n${env.appUrl}/opportunities/track/${token}\n\nIf you did not ask for this, you can ignore this e-mail.\n` });
  return generic;
}

