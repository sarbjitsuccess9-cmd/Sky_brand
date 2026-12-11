import "server-only";
import { exec, one, query } from "@/lib/db";
import { emitEvent } from "@/features/automation/emit";
import { countAudience, nextRecipients, cleanSegment } from "./audience";
import { deliver } from "./core";
import { CHANNELS, isTopic, type Channel, type NotifyTopic, type SegmentFilter } from "./types";

// Admin broadcasts: write once, pick a segment, send now or later. Sending is chunked (300 people per pass) so a big audience never
// blocks a request — the first chunk runs immediately and the sweep (/api/notifications/sweep) finishes the rest.
export type Broadcast = {
  id: number; title: string; body: string; link: string; topic: string; importance: "normal" | "high"; channels: string; segment: string;
  status: "draft" | "scheduled" | "sending" | "sent" | "cancelled" | "failed"; scheduled_at: string | null; started_at: string | null; finished_at: string | null;
  audience_count: number; sent_count: number; push_count: number; email_count: number; failed_count: number; cursor_role: string | null; cursor_id: number; created_by: number | null; created_at: string;
};
export const CHUNK = 300;

export type BroadcastInput = { title: string; body: string; link: string; topic: string; importance: "normal" | "high"; channels: Channel[]; segment: Partial<SegmentFilter>; scheduled_at?: string | null };

export function validateBroadcast(i: BroadcastInput): string | null {
  if (i.title.trim().length < 3) return "Give the message a title (at least 3 characters).";
  if (i.title.length > 160) return "Keep the title under 160 characters.";
  if (i.body.length > 500) return "Keep the message under 500 characters.";
  if (i.link && (!i.link.startsWith("/") || i.link.startsWith("//"))) return "Use an in-app link that starts with / (for example /shop/deals).";
  if (!isTopic(i.topic)) return "Choose a topic.";
  if (!cleanSegment(i.segment).roles.length) return "Pick at least one group of people to send to.";
  return null;
}

export const parseSegment = (b: Pick<Broadcast, "segment">): SegmentFilter => {
  try {
    return cleanSegment(JSON.parse(b.segment) as SegmentFilter);
  } catch {
    return cleanSegment({});
  }
};

export async function saveBroadcast(i: BroadcastInput, staffId: number, id?: number): Promise<number> {
  const seg = JSON.stringify(cleanSegment(i.segment));
  const channels = i.channels.filter((c) => (CHANNELS as readonly string[]).includes(c)).join(",");
  const sched = i.scheduled_at || null;
  const status = sched ? "scheduled" : "draft";
  if (id) {
    await exec(
      "UPDATE sky_notification_broadcasts SET title = ?, body = ?, link = ?, topic = ?, importance = ?, channels = ?, segment = ?, scheduled_at = ?, status = ? WHERE id = ? AND status IN ('draft','scheduled')",
      [i.title.trim(), i.body.trim(), i.link, i.topic, i.importance, channels, seg, sched, status, id],
    );
    return id;
  }
  const r = await exec(
    "INSERT INTO sky_notification_broadcasts (title, body, link, topic, importance, channels, segment, status, scheduled_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [i.title.trim(), i.body.trim(), i.link, i.topic, i.importance, channels, seg, status, sched, staffId],
  );
  return r.insertId;
}

export const getBroadcast = (id: number) => one<Broadcast>("SELECT * FROM sky_notification_broadcasts WHERE id = ?", [id]);
export const listBroadcasts = (limit = 50) => query<Broadcast>("SELECT * FROM sky_notification_broadcasts ORDER BY id DESC LIMIT ?", [limit]);

/** Send everything due in this broadcast's next chunk. Safe to call repeatedly (it resumes after the cursor). */
export async function runBroadcast(id: number, chunk = CHUNK): Promise<Broadcast | null> {
  const claim = await exec(
    "UPDATE sky_notification_broadcasts SET status = 'sending', started_at = COALESCE(started_at, NOW()) WHERE id = ? AND status IN ('draft','scheduled','sending')",
    [id],
  );
  const b = await getBroadcast(id);
  if (!b || (!claim.affectedRows && b.status !== "sending")) return b;
  const seg = parseSegment(b);
  if (!b.audience_count) {
    const c = await countAudience(seg);
    await exec("UPDATE sky_notification_broadcasts SET audience_count = ? WHERE id = ?", [c.total, id]);
    b.audience_count = c.total;
  }
  const people = await nextRecipients(seg, { role: b.cursor_role, id: Number(b.cursor_id) }, chunk);
  if (!people.length) {
    await exec("UPDATE sky_notification_broadcasts SET status = 'sent', finished_at = NOW() WHERE id = ?", [id]);
    void emitEvent("notification.broadcast.sent", { broadcastId: id, sent: b.sent_count, title: b.title }, null);
    return getBroadcast(id);
  }
  const channels = b.channels.split(",").filter((c): c is Channel => (CHANNELS as readonly string[]).includes(c));
  let stored = 0, push = 0, email = 0, failed = 0;
  // 25 at a time keeps memory flat and lets one slow adapter call not stall the whole pass.
  for (let i = 0; i < people.length; i += 25) {
    const r = await deliver({ to: people.slice(i, i + 25), topic: b.topic as NotifyTopic, title: b.title, body: b.body, link: b.link, importance: b.importance, channels, broadcastId: b.id, templateKey: "broadcast" });
    stored += r.stored; push += r.push; email += r.email; failed += r.failed;
  }
  const last = people[people.length - 1]!;
  await exec(
    "UPDATE sky_notification_broadcasts SET cursor_role = ?, cursor_id = ?, sent_count = sent_count + ?, push_count = push_count + ?, email_count = email_count + ?, failed_count = failed_count + ? WHERE id = ?",
    [last.role, last.id, stored, push, email, failed, id],
  );
  // A short page means nobody is left: finish now instead of waiting for another pass.
  if (people.length < chunk) {
    await exec("UPDATE sky_notification_broadcasts SET status = 'sent', finished_at = NOW() WHERE id = ? AND status = 'sending'", [id]);
    void emitEvent("notification.broadcast.sent", { broadcastId: id, sent: b.sent_count + stored, title: b.title }, null);
  }
  return getBroadcast(id);
}

/** Runs all due work: scheduled broadcasts whose time has come and any broadcast still mid-send. */
export async function runDueBroadcasts(maxChunks = 5): Promise<number> {
  const due = await query<{ id: number }>("SELECT id FROM sky_notification_broadcasts WHERE status = 'sending' OR (status = 'scheduled' AND scheduled_at <= NOW()) ORDER BY id LIMIT ?", [maxChunks]);
  for (const d of due) await runBroadcast(d.id);
  return due.length;
}

export async function cancelBroadcast(id: number) {
  return (await exec("UPDATE sky_notification_broadcasts SET status = 'cancelled', finished_at = NOW() WHERE id = ? AND status IN ('draft','scheduled','sending')", [id])).affectedRows > 0;
}

/** "Send a test to me": only the signed-in staff member receives it, on the chosen channels. */
export async function testSend(i: BroadcastInput, staffId: number) {
  return deliver({ to: { role: "admin", id: staffId }, topic: isTopic(i.topic) ? i.topic : "general", title: `[Test] ${i.title}`.slice(0, 160), body: i.body, link: i.link, importance: "normal", channels: i.channels, templateKey: "broadcast.test" });
}
