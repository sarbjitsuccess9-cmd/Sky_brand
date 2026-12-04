import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { exec, one, query } from "@/lib/db";
import { getSession, type Session } from "@/lib/session";
import { teamForTopic } from "./teams";

// Live chat + callbacks core. Docs: docs/modules/support.md.
const GUEST_COOKIE = "sky_chat";

export type Who = { kind: "member"; role: string; id: number; name: string; email: string } | { kind: "guest"; token: string | null };

export async function whoAmI(): Promise<Who> {
  const s = await getSession();
  if (s) return { kind: "member", role: s.role, id: s.uid, name: s.name, email: s.email };
  const token = (await cookies()).get(GUEST_COOKIE)?.value ?? null;
  return { kind: "guest", token: token && /^[a-f0-9]{32}$/.test(token) ? token : null };
}

/** Guests get a random token cookie so they can come back to their chat. Only call from a server action. */
export async function ensureGuestToken(): Promise<string> {
  const jar = await cookies();
  const cur = jar.get(GUEST_COOKIE)?.value;
  if (cur && /^[a-f0-9]{32}$/.test(cur)) return cur;
  const t = randomBytes(16).toString("hex");
  jar.set(GUEST_COOKIE, t, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60 });
  return t;
}

export type Thread = {
  id: number;
  topic: string;
  team: string;
  context: string | null;
  member_role: string | null;
  member_id: number | null;
  guest_token: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  status: "open" | "assigned" | "closed";
  assigned_admin: number | null;
  unread_staff: number;
  unread_member: number;
  last_message_at: string;
  created_at: string;
};
export type ChatMessage = { id: number; sender: "member" | "staff" | "system"; body: string; created_at: string; staff_name?: string | null };

/** Thread this visitor owns (member or guest), or null. */
export async function ownThread(threadId: number, who: Who): Promise<Thread | null> {
  if (who.kind === "member") return one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ? AND member_role = ? AND member_id = ?", [threadId, who.role, who.id]);
  if (!who.token) return null;
  return one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ? AND guest_token = ? AND member_id IS NULL", [threadId, who.token]);
}

export async function openThreadFor(topic: string, who: Who): Promise<Thread | null> {
  if (who.kind === "member")
    return one<Thread>("SELECT * FROM sky_chat_threads WHERE topic = ? AND member_role = ? AND member_id = ? AND status <> 'closed' ORDER BY id DESC LIMIT 1", [topic, who.role, who.id]);
  if (!who.token) return null;
  return one<Thread>("SELECT * FROM sky_chat_threads WHERE topic = ? AND guest_token = ? AND member_id IS NULL AND status <> 'closed' ORDER BY id DESC LIMIT 1", [topic, who.token]);
}

export async function createThread(input: { topic: string; context: string | null; who: Who; guestToken?: string; name: string; phone: string | null; email: string | null }): Promise<number> {
  const team = await teamForTopic(input.topic);
  const m = input.who.kind === "member" ? input.who : null;
  const { insertId } = await exec(
    `INSERT INTO sky_chat_threads (topic, team, context, member_role, member_id, guest_token, name, phone, email)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.topic, team, input.context, m?.role ?? null, m?.id ?? null, m ? null : (input.guestToken ?? null), input.name, input.phone, input.email],
  );
  await exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'system', ?)", [
    insertId,
    "Thanks for reaching out! A Sky Brand specialist joins in a few minutes (9 AM – 9 PM). You can leave this page — we'll keep the chat here for you.",
  ]);
  return insertId;
}

export async function addMessage(threadId: number, sender: "member" | "staff", body: string, staffId?: number) {
  await exec("INSERT INTO sky_chat_messages (thread_id, sender, staff_id, body) VALUES (?, ?, ?, ?)", [threadId, sender, staffId ?? null, body]);
  if (sender === "member") await exec("UPDATE sky_chat_threads SET unread_staff = unread_staff + 1, last_message_at = NOW(), status = IF(status = 'closed', 'open', status), closed_at = NULL WHERE id = ?", [threadId]);
  else await exec("UPDATE sky_chat_threads SET unread_member = unread_member + 1, last_message_at = NOW() WHERE id = ?", [threadId]);
}

export async function messagesAfter(threadId: number, afterId: number): Promise<ChatMessage[]> {
  return query<ChatMessage>(
    `SELECT m.id, m.sender, m.body, m.created_at, TRIM(CONCAT_WS(' ', u.firstname, u.lastname)) AS staff_name
     FROM sky_chat_messages m LEFT JOIN users u ON u.id = m.staff_id
     WHERE m.thread_id = ? AND m.id > ? ORDER BY m.id LIMIT 200`,
    [threadId, afterId],
  );
}

/* ── Staff side ─────────────────────────────────────────────────────────────────────── */
export type AdminThread = Thread & { last_body: string | null; assigned_name: string | null };

export async function adminThreads(f: { team?: string; status?: string }): Promise<AdminThread[]> {
  const w: string[] = [];
  const p: unknown[] = [];
  if (f.team) (w.push("t.team = ?"), p.push(f.team));
  if (f.status === "closed") w.push("t.status = 'closed'");
  else w.push("t.status <> 'closed'");
  return query<AdminThread>(
    `SELECT t.*, (SELECT body FROM sky_chat_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_body,
            TRIM(CONCAT_WS(' ', u.firstname, u.lastname)) AS assigned_name
     FROM sky_chat_threads t LEFT JOIN users u ON u.id = t.assigned_admin
     WHERE ${w.join(" AND ")} ORDER BY t.unread_staff > 0 DESC, t.last_message_at DESC LIMIT 200`,
    p,
  );
}

export async function adminQueueCounts(): Promise<{ team: string; open: number; unread: number }[]> {
  return query("SELECT team, COUNT(*) AS open, SUM(unread_staff > 0) AS unread FROM sky_chat_threads WHERE status <> 'closed' GROUP BY team");
}

export type CallbackRow = {
  id: number;
  topic: string;
  team: string;
  context: string | null;
  member_role: string | null;
  member_id: number | null;
  name: string;
  phone: string;
  preferred_time: string | null;
  note: string | null;
  status: "new" | "called" | "closed";
  staff_note: string | null;
  created_at: string;
};

export async function adminCallbacks(team?: string): Promise<CallbackRow[]> {
  return query<CallbackRow>(
    `SELECT id, topic, team, context, member_role, member_id, name, phone, preferred_time, note, status, staff_note, created_at
     FROM sky_callback_requests ${team ? "WHERE team = ?" : ""} ORDER BY status = 'new' DESC, created_at DESC LIMIT 200`,
    team ? [team] : [],
  );
}

export const memberLabel = (s: Session) => `${s.name || s.email} (${s.role})`;
