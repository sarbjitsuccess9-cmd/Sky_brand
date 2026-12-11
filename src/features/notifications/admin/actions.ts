"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { countAudience } from "../audience";
import { cancelBroadcast, runBroadcast, saveBroadcast, testSend, validateBroadcast, type BroadcastInput } from "../broadcast";
import { sendOnChannel } from "../core";
import { clearPrefCaches, getTopics, setNotificationSetting } from "../prefs";
import { recipientsFor } from "../recipients";
import { runNotificationSweep } from "../sweep";
import { clearTemplateCache, templateDef } from "../templates";
import { CHANNELS, type Channel, type SegmentFilter } from "../types";

// Admin → Notifications. Every action needs staff permission on the "messages" module (edit; log retry = edit).
// Every change is written to the staff audit trail (module "messages").
const log = (action: string, targetId: string | number | null, detail: string) => audit({ action, module: "messages", targetType: "notification", targetId, detail });
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const PATH = "/admin/notifications";
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");

/* ── Broadcasts ───────────────────────────────────────────────────────────────────────── */
export type BroadcastPayload = { title: string; body: string; link: string; topic: string; importance: "normal" | "high"; channels: string[]; segment: Partial<SegmentFilter>; scheduled_at?: string };
export type BroadcastIntent = "draft" | "test" | "send" | "schedule";

const toInput = (p: BroadcastPayload): BroadcastInput => ({
  title: String(p.title ?? "").trim(),
  body: String(p.body ?? "").trim(),
  link: String(p.link ?? "").trim(),
  topic: String(p.topic ?? "offers"),
  importance: p.importance === "high" ? "high" : "normal",
  channels: (p.channels ?? []).filter((c): c is Channel => (CHANNELS as readonly string[]).includes(c)),
  segment: p.segment ?? {},
  scheduled_at: p.scheduled_at ? p.scheduled_at.replace("T", " ") + (p.scheduled_at.length === 16 ? ":00" : "") : null,
});

export async function broadcastAction(intent: BroadcastIntent, payload: BroadcastPayload, id?: number): Promise<NonNullable<ActionResult> & { id?: number }> {
  const s = await requirePermission("messages", "edit");
  const input = toInput(payload);
  const bad = validateBroadcast(input);
  if (bad) return res(false, bad) as NonNullable<ActionResult>;

  if (intent === "test") {
    const r = await testSend(input, s.uid);
    const where = [r.push ? "your phone" : "", r.email ? "your e-mail" : ""].filter(Boolean).join(" and ");
    return { ...res(true, `Test sent to your inbox${where ? `, ${where}` : ""}. Open the bell to see how it looks.`), id } as NonNullable<ActionResult>;
  }
  if (intent === "schedule" && !input.scheduled_at) return res(false, "Pick a date and time to schedule it.") as NonNullable<ActionResult>;
  if (intent === "schedule" && new Date(input.scheduled_at!.replace(" ", "T")).getTime() < Date.now() - 60_000) return res(false, "That time is in the past.") as NonNullable<ActionResult>;
  if (intent !== "schedule") input.scheduled_at = null;

  const bid = await saveBroadcast(input, s.uid, id);
  await log(`notification.broadcast.${intent}`, bid, `"${input.title.slice(0, 80)}" to ${input.segment.roles?.join("/") ?? "?"} via ${input.channels.join("+") || "inbox"}`);
  if (intent === "send") {
    const b = await runBroadcast(bid);
    revalidatePath(PATH);
    const left = b && b.status === "sending";
    return { ...res(true, left ? `Sending started: ${b!.sent_count} delivered so far. The rest follows automatically in the next few minutes.` : `Sent to ${b?.sent_count ?? 0} people.`), id: bid } as NonNullable<ActionResult>;
  }
  revalidatePath(PATH);
  return { ...res(true, intent === "schedule" ? "Scheduled. It goes out at the time you chose." : "Draft saved."), id: bid } as NonNullable<ActionResult>;
}

export async function previewAudienceAction(segment: Partial<SegmentFilter>): Promise<{ total: number; byRole: Record<string, number> }> {
  await requirePermission("messages", "view");
  return countAudience(segment);
}

export async function continueBroadcastAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("messages", "edit");
  const b = await runBroadcast(Number(str(fd, "id")));
  await log("notification.broadcast.continue", Number(str(fd, "id")), `Sent next batch (${b?.sent_count ?? 0} delivered)`);
  revalidatePath(PATH);
  return res(true, b ? (b.status === "sent" ? `Finished: ${b.sent_count} delivered.` : `${b.sent_count} delivered so far.`) : "Broadcast not found.");
}
export async function cancelBroadcastAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("messages", "edit");
  const ok = await cancelBroadcast(Number(str(fd, "id")));
  if (ok) await log("notification.broadcast.cancel", Number(str(fd, "id")), "Cancelled");
  revalidatePath(PATH);
  return ok ? res(true, "Broadcast cancelled. Nothing more will be sent.") : res(false, "That broadcast already finished.");
}

/* ── Templates ────────────────────────────────────────────────────────────────────────── */
export async function saveTemplateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("messages", "edit");
  const key = str(fd, "tpl_key");
  const def = templateDef(key);
  const lang = str(fd, "lang").toLowerCase() || "en";
  const title = str(fd, "title");
  if (!def) return res(false, "Unknown message.");
  if (!/^[a-z]{2}(-[a-z]{2})?$/.test(lang)) return res(false, "Language must be a code such as en or hi.");
  if (title.length < 2) return res(false, "The title can't be empty.");
  const link = str(fd, "link");
  if (link && (!link.startsWith("/") || link.startsWith("//") || /\s/.test(link))) return res(false, "Use an in-app link that starts with /.");
  await exec(
    `INSERT INTO sky_notification_templates (tpl_key, lang, topic, title, body, link, email_subject, description, is_enabled, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE title = VALUES(title), body = VALUES(body), link = VALUES(link), email_subject = VALUES(email_subject), is_enabled = VALUES(is_enabled), updated_by = VALUES(updated_by), updated_at = NOW()`,
    [key, lang, def.topic, title.slice(0, 160), str(fd, "body").slice(0, 500), link.slice(0, 300), str(fd, "email_subject").slice(0, 200) || null, def.description, fd.get("is_enabled") ? 1 : 0, s.uid],
  );
  clearTemplateCache();
  await log("notification.template.save", key, `Edited ${key} (${lang})`);
  revalidatePath(PATH);
  return res(true, `Saved “${key}” (${lang}).`);
}
export async function resetTemplateAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("messages", "edit");
  await log("notification.template.reset", str(fd, "tpl_key"), `Reset ${str(fd, "tpl_key")} (${str(fd, "lang") || "en"})`);
  await exec("DELETE FROM sky_notification_templates WHERE tpl_key = ? AND lang = ?", [str(fd, "tpl_key"), str(fd, "lang") || "en"]);
  clearTemplateCache();
  revalidatePath(PATH);
  return res(true, "Back to the built-in wording.");
}

/* ── Defaults, kill switches, channel settings ────────────────────────────────────────── */
export async function saveSettingsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("messages", "edit");
  const on = (k: string) => (fd.get(k) ? "1" : "0");
  await setNotificationSetting("master_enabled", on("master_enabled"));
  for (const c of CHANNELS) await setNotificationSetting(`channel_${c}`, on(`channel_${c}`));
  const days = Math.min(Math.max(Number(str(fd, "retention_days")) || 180, 30), 3650);
  const hour = Math.min(Math.max(Math.round(Number(str(fd, "digest_hour_ist"))) || 8, 0), 23);
  await setNotificationSetting("retention_days", String(days));
  await setNotificationSetting("digest_hour_ist", String(hour));
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  const qs = str(fd, "quiet_default_start");
  const qe = str(fd, "quiet_default_end");
  await setNotificationSetting("quiet_default_start", hhmm.test(qs) && hhmm.test(qe) ? qs : "");
  await setNotificationSetting("quiet_default_end", hhmm.test(qs) && hhmm.test(qe) ? qe : "");
  for (const t of await getTopics(true)) {
    const flag = (k: string) => (fd.get(`${k}_${t.topic}`) ? 1 : 0);
    await exec(
      "UPDATE sky_notification_topics SET is_enabled = ?, def_push = ?, def_email = ?, def_whatsapp = ?, def_sms = ?, updated_at = NOW() WHERE topic = ?",
      [t.locked ? 1 : flag("on"), flag("push"), flag("email"), flag("whatsapp"), flag("sms"), t.topic],
    );
  }
  clearPrefCaches();
  await log("notification.settings.save", null, `Master ${on("master_enabled") === "1" ? "on" : "OFF"}; channels ${CHANNELS.filter((c) => fd.get(`channel_${c}`)).join("+") || "none"}`);
  revalidatePath(PATH);
  return res(true, "Settings saved. They apply to everything sent from now on.");
}

/* ── Delivery log ─────────────────────────────────────────────────────────────────────── */
export async function retryDeliveryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("messages", "edit");
  const logId = Number(str(fd, "id"));
  const l = await one<{ id: number; notification_id: number | null; user_role: string; user_id: number; channel: Channel; status: string }>("SELECT id, notification_id, user_role, user_id, channel, status FROM sky_notification_log WHERE id = ?", [logId]);
  if (!l?.notification_id || l.channel === ("inbox" as string)) return res(false, "This one can't be retried.");
  if (l.status !== "failed") return res(false, "Only failed deliveries can be retried.");
  const n = await one<{ id: number; topic: string; title: string; body: string; link: string }>("SELECT id, topic, title, body, link FROM sky_notifications WHERE id = ?", [l.notification_id]);
  if (!n) return res(false, "The notification no longer exists.");
  const rc = (await recipientsFor([{ role: l.user_role, id: l.user_id }])).get(`${l.user_role}:${l.user_id}`) ?? { role: l.user_role, id: l.user_id, name: "there", email: null, mobile: null };
  const r = await sendOnChannel(l.channel, n, rc);
  await log("notification.retry", l.id, `Retried ${l.channel} for ${l.user_role}#${l.user_id}: ${r}`);
  await exec("UPDATE sky_notification_log SET status = 'skipped', reason = ? WHERE id = ?", [`retried — new attempt ${r}`, l.id]);
  revalidatePath(PATH);
  return res(r === "sent", r === "sent" ? "Delivered this time." : r === "skipped" ? "Skipped again (see the new log line for why)." : "Failed again — check the provider.");
}

export async function runSweepAction(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  await requirePermission("messages", "edit");
  const r = await runNotificationSweep();
  await log("notification.sweep", null, "Ran reminders and scheduled sends manually");
  revalidatePath(PATH);
  return res(true, `Sweep done: ${r.plans} plan reminders, ${r.webinars} webinar reminders, ${r.broadcasts} broadcast batches, ${r.quiet} held pushes released, ${r.digests} digests, ${r.purged} old rows cleared.`);
}
