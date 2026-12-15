import "server-only";
import { exec, one, query } from "@/lib/db";
import { notify } from "@/features/notifications/notify";

/** Recorded staff↔staff channels, case notes and the context handed over with an escalation. Nothing here is ever edited or deleted. */
export type Msg = { id: number; sender_id: number | null; sender: string; kind: string; body: string; created_at: string };

export async function dmChannel(a: number, b: number, by: number): Promise<number> {
  const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
  const ex = await one<{ id: number }>("SELECT id FROM sky_staff_channels WHERE dm_key = ?", [key]);
  if (ex) return ex.id;
  const r = await exec("INSERT INTO sky_staff_channels (kind, dm_key, created_by) VALUES ('dm', ?, ?)", [key, by]);
  for (const u of new Set([a, b])) await exec("INSERT IGNORE INTO sky_staff_channel_members (channel_id, user_id) VALUES (?,?)", [r.insertId, u]);
  return r.insertId;
}

export async function postStaff(channelId: number, sender: number | null, body: string, kind: "text" | "system" | "handoff" = "text") {
  const r = await exec("INSERT INTO sky_staff_messages (channel_id, sender_id, kind, body) VALUES (?,?,?,?)", [channelId, sender, kind, body.slice(0, 4000)]);
  await exec("UPDATE sky_staff_channels SET last_message_at = NOW() WHERE id = ?", [channelId]);
  if (sender) await exec("UPDATE sky_staff_channel_members SET last_read_msg_id = ? WHERE channel_id = ? AND user_id = ?", [r.insertId, channelId, sender]);
  const others = await query<{ user_id: number; muted: number }>("SELECT user_id, muted FROM sky_staff_channel_members WHERE channel_id = ? AND user_id <> ?", [channelId, sender ?? 0]);
  const name = sender ? (await one<{ n: string }>("SELECT TRIM(CONCAT(firstname,' ',lastname)) AS n FROM users WHERE id = ?", [sender]))?.n : "System";
  for (const o of others) if (!o.muted && kind !== "system") await notify({ to: { role: "admin", id: o.user_id }, topic: "messages", title: `${name}`, body: body.slice(0, 120), link: `/admin/team-chat?c=${channelId}`, dedupe: `staffchat:${channelId}` }).catch(() => undefined);
  return r.insertId;
}

export const channelMessages = (channelId: number, after = 0) =>
  query<Msg>(
    `SELECT m.id, m.sender_id, COALESCE(TRIM(CONCAT(u.firstname,' ',u.lastname)), 'Sky') AS sender, m.kind, m.body, m.created_at
     FROM sky_staff_messages m LEFT JOIN users u ON u.id = m.sender_id WHERE m.channel_id = ? AND m.id > ? ORDER BY m.id LIMIT 300`, [channelId, after],
  );

export type ChannelRow = { id: number; kind: string; name: string | null; subject_type: string | null; subject_id: string | null; last_message_at: string | null; unread: number; others: string; last_body: string | null };
export const myChannels = (uid: number) =>
  query<ChannelRow>(
    `SELECT c.id, c.kind, c.name, c.subject_type, c.subject_id, c.last_message_at,
            (SELECT COUNT(*) FROM sky_staff_messages m WHERE m.channel_id = c.id AND m.id > me.last_read_msg_id AND COALESCE(m.sender_id,0) <> ?) AS unread,
            (SELECT GROUP_CONCAT(u.firstname ORDER BY u.firstname SEPARATOR ', ') FROM sky_staff_channel_members x JOIN users u ON u.id = x.user_id WHERE x.channel_id = c.id AND x.user_id <> ?) AS others,
            (SELECT LEFT(m.body, 70) FROM sky_staff_messages m WHERE m.channel_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_body
     FROM sky_staff_channel_members me JOIN sky_staff_channels c ON c.id = me.channel_id WHERE me.user_id = ? AND c.closed_at IS NULL ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT 80`, [uid, uid, uid],
  ).catch(() => []);

export async function isMember(channelId: number, uid: number) {
  return !!(await one("SELECT 1 AS x FROM sky_staff_channel_members WHERE channel_id = ? AND user_id = ?", [channelId, uid]));
}

export type Note = { id: number; body: string; tags: string | null; pinned: number; staff_name: string | null; created_at: string; src: "case" | "user"; subject: string | null };
/** Everything the next agent should know about this customer: notes from every earlier conversation plus the User 360 notes. */
export async function notesFor(who: { role: string | null; id: number | null; guest: string | null; thread?: number }): Promise<Note[]> {
  const a = who.id && who.role
    ? await query<Note>("SELECT id, body, tags, pinned, staff_name, created_at, 'case' AS src, CONCAT(subject_type, ' #', COALESCE(subject_id,'')) AS subject FROM sky_case_notes WHERE member_role = ? AND member_id = ? ORDER BY pinned DESC, id DESC LIMIT 40", [who.role, who.id])
    : who.guest ? await query<Note>("SELECT id, body, tags, pinned, staff_name, created_at, 'case' AS src, CONCAT(subject_type, ' #', COALESCE(subject_id,'')) AS subject FROM sky_case_notes WHERE guest_token = ? ORDER BY pinned DESC, id DESC LIMIT 40", [who.guest]) : [];
  const b = who.id && who.role ? await query<Note>("SELECT id, body, NULL AS tags, pinned, staff_name, created_at, 'user' AS src, NULL AS subject FROM sky_user_notes WHERE user_role = ? AND user_id = ? AND kind = 'note' ORDER BY id DESC LIMIT 20", [who.role, who.id]).catch(() => []) : [];
  const c = who.thread ? await query<Note>("SELECT id, body, tags, pinned, staff_name, created_at, 'case' AS src, CONCAT(subject_type, ' #', COALESCE(subject_id,'')) AS subject FROM sky_case_notes WHERE subject_type = 'chat_thread' AND subject_id = ? ORDER BY pinned DESC, id DESC LIMIT 40", [String(who.thread)]) : [];
  const seen = new Set(a.map((n) => n.id));
  return [...a, ...c.filter((n) => !seen.has(n.id)), ...b].sort((x, y) => Number(y.pinned) - Number(x.pinned) || String(y.created_at).localeCompare(String(x.created_at)));
}

type Th = { id: number; topic: string | null; team: string | null; member_role: string | null; member_id: number | null; guest_token: string | null; name: string | null; status: string; assigned_admin: number | null; context: string | null };
export const getThread = (id: number) => one<Th>("SELECT id, topic, team, member_role, member_id, guest_token, name, status, assigned_admin, context FROM sky_chat_threads WHERE id = ?", [id]);

/** The text handed to whoever takes a case over: who, what was said last, what earlier agents wrote. */
export async function buildHandoff(threadId: number): Promise<string> {
  const t = await getThread(threadId);
  if (!t) return "";
  const msgs = await query<{ sender: string; body: string }>("SELECT sender, body FROM sky_chat_messages WHERE thread_id = ? AND sender IN ('member','staff') ORDER BY id DESC LIMIT 8", [threadId]);
  const notes = await notesFor({ role: t.member_role, id: t.member_id, guest: t.guest_token });
  const first = (t.name ?? "Customer").split(/\s+/)[0];
  return [
    `Chat #${t.id} · topic ${t.topic ?? "general"} · ${first}${t.member_role ? ` (${t.member_role})` : " (guest)"}`,
    "Last messages:", ...msgs.reverse().map((m) => `  ${m.sender === "member" ? first : "Staff"}: ${m.body.slice(0, 160)}`),
    notes.length ? "Notes from earlier:" : "No earlier notes.", ...notes.slice(0, 5).map((n) => `  - ${n.body.slice(0, 160)}`),
  ].join("\n");
}
