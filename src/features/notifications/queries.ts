import "server-only";
import { exec, one, query } from "@/lib/db";
import { isChatRole } from "@/features/messaging/service";
import { listThreads } from "@/features/messaging/service";
import { inboxPath, type InboxEntry, type NotificationItem } from "./types";

// Reads for the bell, the drawer and the unified Inbox page. Always scoped to the signed-in member (role + id).
export type Who = { role: string; id: number };

type Row = { id: number; topic: string; kind: string | null; title: string; body: string; link: string; read_at: string | null; repeat_count: number; importance: string; created_at: string };
const toItem = (r: Row): NotificationItem => ({ id: r.id, topic: r.topic, kind: r.kind, title: r.title, body: r.body, link: r.link, read: r.read_at != null, count: Number(r.repeat_count) || 1, important: r.importance === "high", created_at: r.created_at });

export async function unreadFor(who: Who): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_notifications WHERE user_role = ? AND user_id = ? AND read_at IS NULL", [who.role, who.id]);
  return Number(r?.n ?? 0);
}

export async function unreadByTopic(who: Who): Promise<Record<string, number>> {
  const rows = await query<{ topic: string; n: number }>("SELECT topic, COUNT(*) AS n FROM sky_notifications WHERE user_role = ? AND user_id = ? AND read_at IS NULL GROUP BY topic", [who.role, who.id]);
  return Object.fromEntries(rows.map((r) => [r.topic, Number(r.n)]));
}

export async function listFor(who: Who, o: { topic?: string; unreadOnly?: boolean; before?: number; limit?: number; excludeThreads?: boolean } = {}): Promise<{ items: NotificationItem[]; hasMore: boolean }> {
  const limit = Math.min(Math.max(o.limit ?? 20, 1), 100);
  const where = ["user_role = ?", "user_id = ?"];
  const params: unknown[] = [who.role, who.id];
  if (o.topic) { where.push("topic = ?"); params.push(o.topic); }
  if (o.unreadOnly) where.push("read_at IS NULL");
  if (o.before) { where.push("id < ?"); params.push(o.before); }
  if (o.excludeThreads) where.push("(dedupe_key IS NULL OR (dedupe_key NOT LIKE 'biz:%' AND dedupe_key NOT LIKE 'chat:%'))");
  const rows = await query<Row>(
    `SELECT id, topic, kind, title, body, link, read_at, repeat_count, importance, created_at FROM sky_notifications WHERE ${where.join(" AND ")} ORDER BY id DESC LIMIT ?`,
    [...params, limit + 1],
  );
  return { items: rows.slice(0, limit).map(toItem), hasMore: rows.length > limit };
}

/** ids omitted → everything (optionally one topic). Returns how many rows changed. */
export async function markReadFor(who: Who, o: { ids?: number[]; topic?: string } = {}): Promise<number> {
  if (o.ids && !o.ids.length) return 0;
  const sql = `UPDATE sky_notifications SET read_at = NOW() WHERE user_role = ? AND user_id = ? AND read_at IS NULL${o.ids ? ` AND id IN (${o.ids.map(() => "?").join(",")})` : ""}${o.topic ? " AND topic = ?" : ""}`;
  const r = await exec(sql, [who.role, who.id, ...(o.ids ?? []), ...(o.topic ? [o.topic] : [])]);
  return r.affectedRows;
}

/** Called when a conversation is opened — the matching "new message" notification is read too. */
export async function markThreadNotificationRead(who: Who, dedupe: string) {
  await exec("UPDATE sky_notifications SET read_at = NOW() WHERE user_role = ? AND user_id = ? AND dedupe_key = ? AND read_at IS NULL", [who.role, who.id, dedupe]).catch(() => undefined);
}

const SUPPORT_LINK: Record<string, string> = { entrepreneur: "/engine/help", vendor: "/seller/help", retailer: "/seller/help" };

/** The one Inbox: notifications + recorded business chats + support conversations, newest first. */
export async function unifiedInbox(who: Who, limit = 60): Promise<InboxEntry[]> {
  const out: InboxEntry[] = [];
  const [notes, threads, support, team] = await Promise.all([
    listFor(who, { limit, excludeThreads: true }),
    isChatRole(who.role) ? listThreads({ role: who.role as never, id: who.id }).catch(() => []) : Promise.resolve([]),
    supportThreads(who),
    who.role === "entrepreneur" ? teamMessages(who.id) : Promise.resolve([] as InboxEntry[]),
  ]);
  for (const n of notes.items) out.push({ key: `n${n.id}`, source: "notification", topic: n.topic, title: n.title, body: n.body, link: n.link, unread: n.read ? 0 : n.count, at: n.created_at, notificationId: n.id, important: n.important });
  for (const t of threads) {
    out.push({
      key: `c${t.id}`, source: "chat", topic: "messages",
      title: t.other.name + (t.label ? ` · ${t.label}` : ""),
      body: t.preview ?? "No messages yet",
      link: `${inboxPath(who.role)}?tab=chats&t=${t.id}`,
      unread: t.muted ? 0 : t.unread, at: t.lastAt ?? "1970-01-01 00:00:00",
    });
  }
  out.push(...support, ...team);
  return out.filter((e) => e.at).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

async function supportThreads(who: Who): Promise<InboxEntry[]> {
  type T = { id: number; topic: string; status: string; unread: number; last_message_at: string; preview: string | null; who: string | null };
  if (who.role === "admin") {
    const rows = await query<T>(
      `SELECT t.id, t.topic, t.status, t.unread_staff AS unread, t.last_message_at, t.name AS who,
              (SELECT body FROM sky_chat_messages m WHERE m.thread_id = t.id AND m.sender IN ('member','staff') ORDER BY m.id DESC LIMIT 1) AS preview
       FROM sky_chat_threads t WHERE t.assigned_admin = ? AND t.status IN ('assigned','open') ORDER BY t.last_message_at DESC LIMIT 20`,
      [who.id],
    ).catch(() => []);
    return rows.map((r) => ({ key: `s${r.id}`, source: "support", topic: "support", title: `Live chat · ${r.who ?? "visitor"}`, body: r.preview ?? r.topic, link: "/admin/support", unread: Number(r.unread), at: r.last_message_at }));
  }
  const rows = await query<T>(
    `SELECT t.id, t.topic, t.status, t.unread_member AS unread, t.last_message_at, NULL AS who,
            (SELECT body FROM sky_chat_messages m WHERE m.thread_id = t.id AND m.sender IN ('member','staff') ORDER BY m.id DESC LIMIT 1) AS preview
     FROM sky_chat_threads t WHERE t.member_role = ? AND t.member_id = ? ORDER BY t.last_message_at DESC LIMIT 10`,
    [who.role, who.id],
  ).catch(() => []);
  return rows.map((r) => ({
    key: `s${r.id}`, source: "support", topic: "support", title: `Sky support · ${r.topic.replace(/[_-]/g, " ")}`, body: r.preview ?? (r.status === "closed" ? "Chat closed" : "Waiting for the team"),
    link: SUPPORT_LINK[who.role] ?? "/support#chat", unread: Number(r.unread), at: r.last_message_at,
  }));
}

async function teamMessages(uid: number): Promise<InboxEntry[]> {
  const r = await one<{ body: string; created_at: string; unread: number }>(
    "SELECT body, created_at, (SELECT COUNT(*) FROM eb_messages u WHERE u.user_id = ? AND u.sender = 'team' AND u.read_at IS NULL) AS unread FROM eb_messages WHERE user_id = ? ORDER BY id DESC LIMIT 1",
    [uid, uid],
  ).catch(() => null);
  return r ? [{ key: "team", source: "support", topic: "support", title: "Sky team · Team & chat", body: r.body.slice(0, 160), link: "/engine/team", unread: Number(r.unread), at: r.created_at }] : [];
}
