import "server-only";
import { exec, one, query } from "@/lib/db";
import { emailEnabled, sendEmail } from "@/features/email/mailer";
import { env } from "@/lib/env";
import { withDbLock } from "@/lib/lock";
import { runDueBroadcasts } from "./broadcast";
import { sendOnChannel } from "./core";
import { notifyTemplate } from "./notify";
import { getNotificationSettings, inQuietHours } from "./prefs";
import { recipientsFor } from "./recipients";
import type { Channel } from "./types";

/**
 * Time-driven work, safe to run as often as you like (every step is idempotent). Call it every 5–15 minutes:
 *   curl -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://your-site/api/notifications/sweep
 * or call runNotificationSweep() from the automation scheduler (AU) as a built-in job.
 *   1. plan reminders (3 days, 1 day, ended)   2. webinar reminders (24 h, 1 h)   3. scheduled / unfinished broadcasts
 *   4. pushes held back by quiet hours         5. e-mail digests                   6. clean-up of old rows
 */
export type SweepResult = { plans: number; webinars: number; broadcasts: number; quiet: number; digests: number; purged: number };

export async function runNotificationSweep(): Promise<SweepResult> {
  // Several app copies may call this at once (cron on each host): only one runs the sweep, the others return zeros.
  const r = await withDbLock("notifications.sweep", sweepOnce);
  return r.ran ? r.value : { plans: 0, webinars: 0, broadcasts: 0, quiet: 0, digests: 0, purged: 0 };
}

async function sweepOnce(): Promise<SweepResult> {
  const out: SweepResult = { plans: 0, webinars: 0, broadcasts: 0, quiet: 0, digests: 0, purged: 0 };
  const step = async (name: string, fn: () => Promise<number>, key: keyof SweepResult) => {
    try {
      out[key] = await fn();
    } catch (e) {
      console.error(`[notify:sweep] ${name} failed:`, (e as Error).message);
    }
  };
  await step("plans", planReminders, "plans");
  await step("webinars", webinarReminders, "webinars");
  await step("broadcasts", () => runDueBroadcasts(), "broadcasts");
  await step("quiet", releaseQuiet, "quiet");
  await step("digests", sendDigests, "digests");
  await step("purge", purge, "purged");
  return out;
}

/* ── 1. Plan expiry ───────────────────────────────────────────────────────────────────── */
const PLAN_LABEL = (p: string) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : "Sky");
async function planReminders(): Promise<number> {
  let n = 0;
  const rows = await query<{ id: number; plan: string; end: string; days: number }>(
    `SELECT id, COALESCE(NULLIF(sky_plan, ''), subscription_plan) AS plan, DATE_FORMAT(subscription_end_date, '%Y-%m-%d') AS end, DATEDIFF(subscription_end_date, CURDATE()) AS days
     FROM eb_vendor_list WHERE is_active = 1 AND subscription_end_date IS NOT NULL AND DATEDIFF(subscription_end_date, CURDATE()) BETWEEN -3 AND 3 LIMIT 2000`,
  );
  for (const r of rows) {
    const days = Number(r.days);
    const who = { role: "entrepreneur", id: r.id };
    const plan = PLAN_LABEL(String(r.plan ?? ""));
    const link = `/engine/billing/renew?plan=${encodeURIComponent(String(r.plan ?? ""))}`; // PX: reminders go straight to the renewal checkout
    if (days === 3 || days === 2) await notifyTemplate("plan.expiring", who, { plan, when: "in 3 days" }, { kind: "plan", link, dedupe: `plan:${r.id}:${r.end}:3d`, once: true });
    else if (days === 1) await notifyTemplate("plan.expiring", who, { plan, when: "tomorrow" }, { kind: "plan", link, importance: "high", dedupe: `plan:${r.id}:${r.end}:1d`, once: true });
    else if (days <= 0) await notifyTemplate("plan.expired", who, { plan }, { kind: "plan", link, importance: "high", dedupe: `plan:${r.id}:${r.end}:ended`, once: true });
    else continue;
    n++;
  }
  return n;
}

/* ── 2. Webinar reminders (signed-in registrants; guests get the e-mail reminder from the webinars module) ───────────── */
async function webinarReminders(): Promise<number> {
  let n = 0;
  const base = `SELECT r.id, r.user_role, r.user_id, w.title, w.slug, r.token FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id
    WHERE w.status = 'published' AND r.status = 'registered' AND r.pay_status <> 'pending' AND r.user_role IS NOT NULL AND r.user_id IS NOT NULL`;
  const day = await query<{ id: number; user_role: string; user_id: number; title: string; slug: string; token: string }>(`${base} AND w.starts_at > UTC_TIMESTAMP() + INTERVAL 2 HOUR AND w.starts_at <= UTC_TIMESTAMP() + INTERVAL 24 HOUR LIMIT 2000`);
  const hour = await query<{ id: number; user_role: string; user_id: number; title: string; slug: string; token: string }>(`${base} AND w.starts_at > UTC_TIMESTAMP() AND w.starts_at <= UTC_TIMESTAMP() + INTERVAL 90 MINUTE LIMIT 2000`);
  for (const [rows, when, key] of [[day, "tomorrow", "24h"], [hour, "in about an hour", "1h"]] as const) {
    for (const r of rows) {
      await notifyTemplate("webinar.reminder", { role: r.user_role, id: r.user_id }, { title: r.title, when, link: `/webinars/${r.slug}?t=${r.token}` }, { kind: "webinar", dedupe: `webinar:${r.id}:${key}`, once: true, importance: key === "1h" ? "high" : "normal" });
      n++;
    }
  }
  return n;
}

/* ── 4. Pushes held by quiet hours ────────────────────────────────────────────────────── */
async function releaseQuiet(): Promise<number> {
  const rows = await query<{ id: number; notification_id: number; user_role: string; user_id: number; channel: Channel }>(
    "SELECT id, notification_id, user_role, user_id, channel FROM sky_notification_log WHERE status = 'queued' AND channel <> 'email' AND reason LIKE 'quiet hours%' ORDER BY id LIMIT 300",
  );
  let n = 0;
  for (const r of rows) {
    const o = await one<{ quiet_start: string | null; quiet_end: string | null }>("SELECT quiet_start, quiet_end FROM sky_notification_user WHERE user_role = ? AND user_id = ?", [r.user_role, r.user_id]);
    if (o && inQuietHours(o)) continue; // still quiet
    const note = await one<{ id: number; topic: string; title: string; body: string; link: string; read_at: string | null }>("SELECT id, topic, title, body, link, read_at FROM sky_notifications WHERE id = ?", [r.notification_id]);
    await exec("UPDATE sky_notification_log SET status = 'skipped', reason = 'released after quiet hours' WHERE id = ?", [r.id]);
    if (!note || note.read_at) continue; // they already saw it in the app
    const rc = (await recipientsFor([{ role: r.user_role, id: r.user_id }])).get(`${r.user_role}:${r.user_id}`) ?? { role: r.user_role, id: r.user_id, name: "there", email: null, mobile: null };
    await sendOnChannel(r.channel, note, rc);
    n++;
  }
  return n;
}

/* ── 5. E-mail digests ────────────────────────────────────────────────────────────────── */
async function sendDigests(): Promise<number> {
  const s = await getNotificationSettings();
  const hour = Number(s.digest_hour_ist ?? "8");
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  if (ist.getUTCHours() < hour) return 0;
  const people = await query<{ user_role: string; user_id: number; digest: "daily" | "weekly"; last_digest_at: string | null }>(
    `SELECT DISTINCT l.user_role, l.user_id, u.digest, u.last_digest_at FROM sky_notification_log l JOIN sky_notification_user u ON u.user_role = l.user_role AND u.user_id = l.user_id
     WHERE l.status = 'queued' AND l.channel = 'email' AND l.reason LIKE '%digest' AND u.digest <> 'off'
       AND (u.last_digest_at IS NULL OR u.last_digest_at < NOW() - INTERVAL IF(u.digest = 'daily', 20, 150) HOUR) LIMIT 200`,
  );
  let sent = 0;
  for (const p of people) {
    const items = await query<{ log_id: number; title: string; body: string; link: string; read_at: string | null }>(
      `SELECT l.id AS log_id, n.title, n.body, n.link, n.read_at FROM sky_notification_log l JOIN sky_notifications n ON n.id = l.notification_id
       WHERE l.user_role = ? AND l.user_id = ? AND l.status = 'queued' AND l.channel = 'email' AND l.reason LIKE '%digest' ORDER BY l.id LIMIT 50`,
      [p.user_role, p.user_id],
    );
    if (!items.length) continue;
    const ids = items.map((i) => i.log_id);
    const unread = items.filter((i) => !i.read_at);
    const rc = (await recipientsFor([{ role: p.user_role, id: p.user_id }])).get(`${p.user_role}:${p.user_id}`);
    let status: "sent" | "skipped" | "failed" = "skipped";
    let reason = "everything was already read in the app";
    if (unread.length) {
      if (!rc?.email) reason = "no e-mail address on file";
      else if (!emailEnabled()) reason = "e-mail provider not configured";
      else {
        const lines = unread.map((i) => `• ${i.title}${i.body ? ` — ${i.body}` : ""}${i.link ? `\n  ${env.appUrl}${i.link}` : ""}`).join("\n");
        const r = await sendEmail({ to: rc.email, subject: `Your Sky Brand ${p.digest === "weekly" ? "weekly" : "daily"} summary (${unread.length})`, templateParams: { name: rc.name, message: `Hi ${rc.name},\n\nHere is what you missed:\n\n${lines}\n\n— Sky Brand` } });
        status = r.sent ? "sent" : "failed";
        reason = r.sent ? `digest of ${unread.length}` : "e-mail provider refused the message";
      }
    }
    await exec(`UPDATE sky_notification_log SET status = ?, reason = ?, sent_at = ? WHERE id IN (${ids.map(() => "?").join(",")})`, [status, reason, status === "sent" ? new Date() : null, ...ids]);
    await exec("UPDATE sky_notification_user SET last_digest_at = NOW() WHERE user_role = ? AND user_id = ?", [p.user_role, p.user_id]);
    if (status === "sent") sent++;
  }
  return sent;
}

/* ── 6. Clean-up ──────────────────────────────────────────────────────────────────────── */
async function purge(): Promise<number> {
  const s = await getNotificationSettings();
  const days = Math.max(30, Number(s.retention_days ?? "180") || 180);
  const a = await exec("DELETE FROM sky_notifications WHERE read_at IS NOT NULL AND created_at < NOW() - INTERVAL ? DAY LIMIT 5000", [days]);
  const b = await exec("DELETE FROM sky_notification_log WHERE created_at < NOW() - INTERVAL ? DAY LIMIT 5000", [days]);
  return a.affectedRows + b.affectedRows;
}

