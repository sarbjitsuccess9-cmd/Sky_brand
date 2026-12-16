import "server-only";
import { exec, one, query } from "@/lib/db";
import { emitEvent } from "./emit";
import { resumeScheduled, retryStuckEvents } from "./engine";
import { retryDueDeliveries } from "./webhooks";
import { STAFF_JOBS } from "@/features/staffv2/jobs";

/**
 * SCHEDULER. Jobs are rows in sky_jobs (label, interval, on/off) bound to a handler below by `job_key`.
 * Something external calls the runner every minute or so:
 *   POST /api/automation/run   (header  x-automation-secret: $AUTOMATION_SECRET)    or    node scripts/automation-run.mjs
 * runDueJobs() runs every enabled job whose next_run_at has passed (a crude lock stops two runners doing one job twice).
 * Jobs that *notice* something (unanswered chat, overdue request, stale enquiry) emit an event — rules decide what to do about it.
 */
type JobFn = () => Promise<string>;

const alreadyEmitted = async (type: string, key: string, id: number, withinDays = 30) => {
  const r = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_auto_events WHERE type = ? AND created_at > NOW() - INTERVAL ? DAY AND JSON_VALUE(payload, '$.${key}') = ?`, [type, withinDays, String(id)]).catch(() => null);
  return Number(r?.n) > 0;
};

export const JOB_HANDLERS: Record<string, JobFn> = {
  ...STAFF_JOBS, // staff v2: scheduled messages, SLA sweep, score refresh, audit seals, retention
  "events.retry": async () => `${await retryStuckEvents()} stuck event(s) re-run`,
  "webhooks.retry": async () => `${await retryDueDeliveries()} webhook delivery retries`,
  "automation.resume": async () => `${await resumeScheduled()} paused rule(s) resumed`,

  "chat.unanswered": async () => {
    const rows = await query<{ id: number; team: string; assigned_admin: number | null; msg_id: number; mins: number; member_role: string | null; member_id: number | null }>(
      `SELECT t.id, t.team, t.assigned_admin, t.member_role, t.member_id, m.id AS msg_id, TIMESTAMPDIFF(MINUTE, m.created_at, NOW()) AS mins
       FROM sky_chat_threads t
       JOIN sky_chat_messages m ON m.id = (SELECT MAX(x.id) FROM sky_chat_messages x WHERE x.thread_id = t.id AND x.sender IN ('member','staff','bot'))
       WHERE t.status <> 'closed' AND m.sender = 'member' AND m.created_at < NOW() - INTERVAL 5 MINUTE AND m.created_at > NOW() - INTERVAL 1 DAY
       ORDER BY m.id LIMIT 50`);
    let n = 0;
    for (const r of rows) {
      if (await alreadyEmitted("chat.unanswered", "messageId", r.msg_id, 2)) continue;
      await emitEvent("chat.unanswered", { threadId: r.id, messageId: r.msg_id, team: r.team, assignedStaff: r.assigned_admin, waitingMinutes: r.mins, userRole: r.member_role, userId: r.member_id });
      n++;
    }
    return `${n} chat(s) waiting more than 5 minutes`;
  },
  "requests.overdue": async () => {
    const rows = await query<{ id: number; topic: string; assigned_staff: number | null; mins: number }>(
      "SELECT id, topic, assigned_staff, TIMESTAMPDIFF(MINUTE, due_at, NOW()) AS mins FROM sky_requests WHERE status IN ('requested','assigned','in_progress') AND due_at IS NOT NULL AND due_at < NOW() ORDER BY due_at LIMIT 50");
    let n = 0;
    for (const r of rows) {
      if (await alreadyEmitted("request.overdue", "requestId", r.id, 30)) continue;
      await emitEvent("request.overdue", { requestId: r.id, topic: r.topic, assignedStaff: r.assigned_staff, overdueMinutes: r.mins });
      n++;
    }
    return `${n} request(s) newly past their SLA`;
  },
  "enquiries.stale": async () => {
    const rows = await query<{ id: number; owner_id: number; hrs: number }>("SELECT id, owner_id, TIMESTAMPDIFF(HOUR, created_at, NOW()) AS hrs FROM sky_store_enquiries WHERE status = 'new' AND created_at < NOW() - INTERVAL 24 HOUR AND created_at > NOW() - INTERVAL 14 DAY ORDER BY id LIMIT 50").catch(() => []);
    let n = 0;
    for (const r of rows) {
      if (await alreadyEmitted("enquiry.stale", "enquiryId", r.id, 30)) continue;
      await emitEvent("enquiry.stale", { enquiryId: r.id, ownerRole: "entrepreneur", ownerId: r.owner_id, waitingHours: r.hrs });
      n++;
    }
    return `${n} enquiry(ies) waiting over 24 h`;
  },
  "documents.stale": async () => {
    const rows = await query<{ id: number; user_id: number; name: string | null; hrs: number }>(
      "SELECT r.id, r.user_id, t.name, TIMESTAMPDIFF(HOUR, r.submitted_at, NOW()) AS hrs FROM user_registrations r LEFT JOIN registration_types t ON t.id = r.registration_type_id WHERE r.status = 'pending' AND r.submitted_at < NOW() - INTERVAL 48 HOUR ORDER BY r.id LIMIT 50").catch(() => []);
    let n = 0;
    for (const r of rows) {
      if (await alreadyEmitted("document.stale", "registrationId", r.id, 30)) continue;
      await emitEvent("document.stale", { registrationId: r.id, type: r.name ?? "document", waitingHours: r.hrs, userRole: "entrepreneur", userId: r.user_id });
      n++;
    }
    return `${n} document(s) waiting over 48 h`;
  },
  "digest.daily": async () => {
    const c = async (sql: string) => Number((await one<{ n: number }>(sql).catch(() => null))?.n ?? 0);
    const payload = {
      date: new Date().toISOString().slice(0, 10),
      orders: await c("SELECT COUNT(*) AS n FROM order_list WHERE date_created > NOW() - INTERVAL 1 DAY"),
      signups: (await c("SELECT COUNT(*) AS n FROM client_list WHERE date_created > NOW() - INTERVAL 1 DAY")) + (await c("SELECT COUNT(*) AS n FROM eb_vendor_list WHERE registration_date > NOW() - INTERVAL 1 DAY")),
      enquiries: await c("SELECT COUNT(*) AS n FROM sky_store_enquiries WHERE created_at > NOW() - INTERVAL 1 DAY"),
      openChats: await c("SELECT COUNT(*) AS n FROM sky_chat_threads WHERE status <> 'closed'"),
      pendingDocs: await c("SELECT COUNT(*) AS n FROM user_registrations WHERE status = 'pending'"),
      openRequests: await c("SELECT COUNT(*) AS n FROM sky_requests WHERE status IN ('requested','assigned','in_progress')"),
    };
    await emitEvent("digest.daily", payload);
    return `digest emitted (${payload.orders} orders, ${payload.signups} sign-ups)`;
  },
  "automation.cleanup": async () => {
    const a = await exec("DELETE FROM sky_auto_events WHERE created_at < NOW() - INTERVAL 90 DAY");
    const b = await exec("DELETE FROM sky_automation_runs WHERE created_at < NOW() - INTERVAL 90 DAY");
    const c = await exec("DELETE FROM sky_webhook_deliveries WHERE created_at < NOW() - INTERVAL 60 DAY");
    const d = await exec("DELETE FROM sky_ai_calls WHERE created_at < NOW() - INTERVAL 180 DAY");
    const e = await exec("DELETE FROM sky_job_runs WHERE started_at < NOW() - INTERVAL 30 DAY");
    await exec("DELETE FROM sky_automation_scheduled WHERE status <> 'waiting' AND created_at < NOW() - INTERVAL 30 DAY");
    return `purged ${a.affectedRows} events, ${b.affectedRows} runs, ${c.affectedRows} deliveries, ${d.affectedRows} AI calls, ${e.affectedRows} job runs`;
  },
  "leads.sweep": async () => (await import("@/features/leads/core")).runLeadSweep(), // LD
  "docs.sweep": async () => { // LD
    const [d, e] = await Promise.all([import("@/features/docmgmt/core"), import("@/features/enquiries/sweep")]);
    return `${await d.runDocSweep()}; ${await e.runEnquirySweep()}`;
  },
  "plans.expiry": async () => { // PX
    const { runPlanExpiry, runSummary } = await import("@/features/coupons/expiry");
    return runSummary(await runPlanExpiry());
  },
  "leadgen.batches": async () => (await import("@/features/leadgen/admin/core")).runBatchSweep(), // LG
  "books.sync": async () => (await import("@/features/books/jobs")).runBooksSync(), // FB
  "books.reminders": async () => (await import("@/features/books/jobs")).runBooksReminders(), // FB
  "notifications.sweep": async () => {
    const { runNotificationSweep } = await import("@/features/notifications/sweep");
    const r = await runNotificationSweep();
    return JSON.stringify(r).slice(0, 300);
  },
};

export type JobRow = { id: number; job_key: string; label: string; description: string | null; every_minutes: number; enabled: number; next_run_at: string | null; last_run_at: string | null; last_status: string | null; last_result: string | null; last_ms: number | null; locked_until: string | null };
export type JobOutcome = { key: string; status: "ok" | "error" | "skipped"; result: string; ms: number };

async function runOne(j: JobRow, force: boolean): Promise<JobOutcome> {
  const fn = JOB_HANDLERS[j.job_key];
  if (!fn) return { key: j.job_key, status: "skipped", result: "No handler for this job", ms: 0 };
  const lock = await exec("UPDATE sky_jobs SET locked_until = NOW() + INTERVAL 5 MINUTE WHERE id = ? AND (locked_until IS NULL OR locked_until < NOW())", [j.id]);
  if (!lock.affectedRows) return { key: j.job_key, status: "skipped", result: "Already running", ms: 0 };
  const t0 = Date.now();
  let status: "ok" | "error" = "ok";
  let result = "";
  try {
    result = (await fn()).slice(0, 480);
  } catch (e) {
    status = "error";
    result = String((e as Error)?.message ?? e).slice(0, 480);
  }
  const ms = Date.now() - t0;
  await exec("UPDATE sky_jobs SET last_run_at = NOW(), last_status = ?, last_result = ?, last_ms = ?, locked_until = NULL, next_run_at = NOW() + INTERVAL every_minutes MINUTE WHERE id = ?", [status, result, ms, j.id]);
  await exec("INSERT INTO sky_job_runs (job_key, status, result, error, duration_ms) VALUES (?,?,?,?,?)", [j.job_key, status, status === "ok" ? result : null, status === "error" ? result : null, ms]).catch(() => undefined);
  void force;
  return { key: j.job_key, status, result, ms };
}

/** Runs every due job (or one named job, even if switched off / not due when `force`). */
export async function runDueJobs(opts: { only?: string; force?: boolean } = {}): Promise<JobOutcome[]> {
  const jobs = await query<JobRow>(
    opts.only ? "SELECT * FROM sky_jobs WHERE job_key = ?" : "SELECT * FROM sky_jobs WHERE enabled = 1 AND (next_run_at IS NULL OR next_run_at <= NOW()) ORDER BY next_run_at",
    opts.only ? [opts.only] : [],
  );
  const out: JobOutcome[] = [];
  for (const j of jobs) {
    if (opts.only && !opts.force && !j.enabled) {
      out.push({ key: j.job_key, status: "skipped", result: "Job is switched off", ms: 0 });
      continue;
    }
    out.push(await runOne(j, Boolean(opts.force)));
  }
  return out;
}
