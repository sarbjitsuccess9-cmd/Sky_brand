import "server-only";
import { safePath } from "@/lib/safeRedirect";
import { exec, one, query } from "@/lib/db";
import { adapterFor } from "./channels";
import { channelOn, getNotificationSettings, getTopic, getTopics, inQuietHours, wants, type Prefs, type TopicRow, type UserOpts } from "./prefs";
import { recipientsFor, type Recipient } from "./recipients";
import { CHANNELS, isTopic, type Channel } from "./types";

// The notification engine: store in the inbox, then fan out to push / e-mail / WhatsApp / SMS according to the topic defaults,
// the member's own choices, quiet hours, digest and the admin kill switches. Every attempt is written to sky_notification_log.

export type NotifyTarget = { role: string; id: number };
export type NotifyInput = {
  to: NotifyTarget | NotifyTarget[];
  topic?: "orders" | "support" | "offers" | "account" | "general" | "payments" | "messages" | "leads" | "plans" | "documents" | "reviews" | "stock" | "learning" | "webinars" | "funding" | "influencers" | "network";
  title: string;
  body?: string;
  link?: string;
  /** Finer type inside a topic ("order", "stock", "return"…) — drives icons/colours. */
  kind?: string;
  /** Same key + still unread → one row that is updated ("3 new messages") instead of a pile of rows; no repeat push/e-mail. */
  dedupe?: string;
  /** With `dedupe`: never send twice for the same key even after it was read (reminders). */
  once?: boolean;
  importance?: "normal" | "high";
  /** Send on exactly these extra channels (still respecting the member's explicit "off"); default = topic defaults + member choices. */
  channels?: Channel[];
  /** Used by templates / broadcasts. */
  templateKey?: string;
  broadcastId?: number;
  emailSubject?: string;
};

export type DeliverResult = { stored: number; collapsed: number; suppressed: number; push: number; email: number; failed: number; queued: number };
const empty = (): DeliverResult => ({ stored: 0, collapsed: 0, suppressed: 0, push: 0, email: 0, failed: 0, queued: 0 });

const cleanLink = (l?: string) => (l ? safePath(l, "").slice(0, 300) : "");

type LogRow = { notificationId: number | null; broadcastId?: number | null; role: string; id: number; topic: string; channel: Channel | "inbox"; status: "queued" | "sent" | "failed" | "skipped" | "suppressed"; reason?: string | null; title?: string };
export async function logDelivery(r: LogRow) {
  await exec(
    "INSERT INTO sky_notification_log (notification_id, broadcast_id, user_role, user_id, topic, channel, status, reason, title, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [r.notificationId, r.broadcastId ?? null, r.role, r.id, r.topic, r.channel, r.status, r.reason?.slice(0, 200) ?? null, r.title?.slice(0, 160) ?? null, r.status === "sent" ? new Date() : null],
  ).catch(() => undefined);
}

/** Loads every member's choices for a set of targets in one query per table. */
async function loadPrefs(targets: NotifyTarget[]): Promise<Map<string, Prefs>> {
  const out = new Map<string, Prefs>();
  for (const t of targets) out.set(`${t.role}:${t.id}`, { overrides: {}, opts: { quiet_start: null, quiet_end: null, digest: "off", lang: "en" } });
  const byRole = new Map<string, number[]>();
  for (const t of targets) (byRole.get(t.role) ?? byRole.set(t.role, []).get(t.role)!).push(t.id);
  for (const [role, ids] of byRole) {
    const [prefs, opts] = await Promise.all([
      query<{ user_id: number; topic: string; channel: string; enabled: number }>("SELECT user_id, topic, channel, enabled FROM sky_notification_prefs WHERE user_role = ? AND user_id IN (?)", [role, ids]).catch(() => []),
      query<UserOpts & { user_id: number }>("SELECT user_id, quiet_start, quiet_end, digest, lang FROM sky_notification_user WHERE user_role = ? AND user_id IN (?)", [role, ids]).catch(() => []),
    ]);
    for (const p of prefs) out.get(`${role}:${p.user_id}`)!.overrides[`${p.topic}|${p.channel}`] = !!p.enabled;
    for (const o of opts) out.get(`${role}:${o.user_id}`)!.opts = { quiet_start: o.quiet_start, quiet_end: o.quiet_end, digest: o.digest, lang: o.lang };
  }
  return out;
}

/** Which extra channels apply to this member for this notification. */
function channelsFor(topic: TopicRow, p: Prefs, n: NotifyInput): Channel[] {
  return CHANNELS.filter((c) => {
    if (n.channels) return n.channels.includes(c) && (topic.locked || p.overrides[`${topic.topic}|${c}`] !== false);
    return wants(topic, p, c);
  });
}

export type StoredNotification = { id: number; topic: string; title: string; body: string; link: string };

/** Sends one stored notification down one channel and logs the result. */
export async function sendOnChannel(c: Channel, row: StoredNotification, to: Recipient, subject?: string, broadcastId?: number | null): Promise<"sent" | "failed" | "skipped"> {
  const a = adapterFor(c);
  let r: { status: "sent" | "failed" | "skipped"; reason?: string };
  try {
    r = await a.send({ notificationId: row.id, to, topic: row.topic, title: row.title, body: row.body, link: row.link, subject });
  } catch (e) {
    r = { status: "failed", reason: (e as Error).message };
  }
  await logDelivery({ notificationId: row.id, broadcastId, role: to.role, id: to.id, topic: row.topic, channel: c, status: r.status, reason: r.reason, title: row.title });
  return r.status;
}

/** Full delivery. Never throws; returns counts (notify() ignores them, admin broadcasts show them). */
export async function deliver(n: NotifyInput): Promise<DeliverResult> {
  const res = empty();
  try {
    const targets = [...new Map((Array.isArray(n.to) ? n.to : [n.to]).filter((t) => t && t.id > 0 && t.role).map((t) => [`${t.role}:${t.id}`, t])).values()].slice(0, 5000);
    if (!targets.length || !n.title) return res;
    const settings = await getNotificationSettings();
    const topicKey = isTopic(n.topic) ? n.topic : "general";
    const topic = (await getTopic(topicKey)) ?? ({ topic: topicKey, label: topicKey, description: "", sort_order: 0, is_enabled: 1, locked: 0, def_push: 1, def_email: 0, def_whatsapp: 0, def_sms: 0 } as TopicRow);
    const title = n.title.slice(0, 160);
    const body = (n.body ?? "").slice(0, 500);
    const link = cleanLink(n.link);

    if ((settings.master_enabled ?? "1") === "0" || (!topic.is_enabled && !topic.locked)) {
      res.suppressed = targets.length;
      for (const t of targets.slice(0, 50)) await logDelivery({ notificationId: null, broadcastId: n.broadcastId, role: t.role, id: t.id, topic: topicKey, channel: "inbox", status: "suppressed", reason: (settings.master_enabled ?? "1") === "0" ? "all notifications switched off" : `topic "${topic.label}" switched off`, title });
      return res;
    }

    const prefs = await loadPrefs(targets);
    const pushOn = await channelOn("push");
    const emailOn = await channelOn("email");
    const wa = await channelOn("whatsapp");
    const sms = await channelOn("sms");
    const on: Record<Channel, boolean> = { push: pushOn, email: emailOn, whatsapp: wa, sms };

    // Who needs an address lookup? Only members who will get e-mail / WhatsApp / SMS.
    const wanted = new Map<string, Channel[]>();
    for (const t of targets) {
      const key = `${t.role}:${t.id}`;
      wanted.set(key, channelsFor(topic, prefs.get(key)!, n));
    }
    const needAddr = targets.filter((t) => wanted.get(`${t.role}:${t.id}`)!.some((c) => c !== "push" && on[c]));
    const addr = needAddr.length ? await recipientsFor(needAddr) : new Map<string, Recipient>();

    for (const t of targets) {
      const key = `${t.role}:${t.id}`;
      const p = prefs.get(key)!;
      let notificationId = 0;
      let isNew = true;

      if (n.dedupe) {
        const ex = await one<{ id: number; read_at: string | null }>("SELECT id, read_at FROM sky_notifications WHERE user_role = ? AND user_id = ? AND dedupe_key = ? ORDER BY id DESC LIMIT 1", [t.role, t.id, n.dedupe.slice(0, 120)]);
        if (ex && n.once) continue;
        if (ex && !ex.read_at) {
          await exec(
            "UPDATE sky_notifications SET title = ?, body = ?, link = ?, repeat_count = LEAST(repeat_count + 1, 999), created_at = NOW(), updated_at = NOW(), push_status = 'none' WHERE id = ?",
            [title, body, link, ex.id],
          );
          res.collapsed++;
          notificationId = ex.id;
          isNew = false;
        }
      }
      if (isNew) {
        const ins = await exec(
          "INSERT INTO sky_notifications (user_role, user_id, topic, kind, title, body, link, dedupe_key, template_key, broadcast_id, importance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [t.role, t.id, topicKey, n.kind?.slice(0, 30) ?? null, title, body, link, n.dedupe?.slice(0, 120) ?? null, n.templateKey?.slice(0, 80) ?? null, n.broadcastId ?? null, n.importance === "high" ? "high" : "normal"],
        );
        notificationId = ins.insertId;
        res.stored++;
      }
      if (!isNew) continue; // the member already has this one unread — no second push / e-mail

      const row: StoredNotification = { id: notificationId, topic: topicKey, title, body, link };
      const rcpt = addr.get(key) ?? { role: t.role, id: t.id, name: "there", email: null, mobile: null };
      const high = n.importance === "high";
      for (const c of wanted.get(key)!) {
        if (!on[c]) {
          await logDelivery({ notificationId, broadcastId: n.broadcastId, role: t.role, id: t.id, topic: topicKey, channel: c, status: "suppressed", reason: `${c} switched off by Sky`, title });
          res.suppressed++;
          continue;
        }
        if (c !== "email" && !high && inQuietHours(p.opts)) {
          await logDelivery({ notificationId, broadcastId: n.broadcastId, role: t.role, id: t.id, topic: topicKey, channel: c, status: "queued", reason: "quiet hours — will send later", title });
          res.queued++;
          continue;
        }
        if (c === "email" && !high && p.opts.digest !== "off" && !topic.locked) {
          await logDelivery({ notificationId, broadcastId: n.broadcastId, role: t.role, id: t.id, topic: topicKey, channel: "email", status: "queued", reason: `${p.opts.digest} digest`, title });
          res.queued++;
          continue;
        }
        const s = await sendOnChannel(c, row, rcpt, n.emailSubject, n.broadcastId);
        if (s === "sent" && (c === "push" || c === "email")) res[c]++;
        else if (s === "failed") res.failed++;
      }
    }
  } catch (e) {
    console.error("[notify] deliver failed:", (e as Error).message);
  }
  return res;
}

export { getTopics };
