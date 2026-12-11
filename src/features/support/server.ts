import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { getSession } from "@/lib/session";
import { teamForTopic } from "./teams";
import * as core from "./routing-core";
import { queueEta } from "./assign";
import { drainRequests } from "./requests-core";
import { notifyStaffNewChat, notifySupportReply } from "@/features/notifications/events";
import { emitEvent } from "@/features/automation/emit"; // AU

// Live chat + callbacks core (server side). Routing rules live in routing-core.ts. Docs: docs/modules/support.md.
const GUEST_COOKIE = "sky_chat";

/** Adapts a pooled transaction to the routing core's Db/Tx interface. */
const adapt = (c: PoolConnection): core.Db => ({ query: (sql, p) => query(sql, p, c) as never, exec: (sql, p) => exec(sql, p, c) });
export const tx: core.Tx = (fn) => transaction((c) => fn(adapt(c)));

let lastMaintain = 0;
/** Re-assign stale chats + drain the queue. Cheap; called from heartbeats, widget polls, status changes (≥ 5 s apart unless forced). */
export async function maintain(force = false) {
  if (!force && Date.now() - lastMaintain < 5000) return;
  lastMaintain = Date.now();
  try {
    await core.maintain(tx);
    await drainRequests(tx); // call-backs / requests waiting for a live role-holder
  } catch (e) {
    console.error("[chat] maintain failed", (e as Error)?.message);
  }
}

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

export type ThreadStatus = "open" | "assigned" | "closed" | "queued";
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
  status: ThreadStatus;
  assigned_admin: number | null;
  claimed: number;
  overloaded: number;
  assigned_at: string | null;
  queue_since: string | null;
  chips_used: number;
  typing_member_at: string | null;
  typing_staff_at: string | null;
  member_read_msg_id: number;
  staff_read_msg_id: number;
  close_note: string | null;
  close_tag: string | null;
  unread_staff: number;
  unread_member: number;
  last_message_at: string;
  created_at: string;
};
export type Chip = { label: string; topic: string };
export type ChatMessage = { id: number; sender: "member" | "staff" | "system" | "bot"; body: string; created_at: string; staff_name?: string | null; chips?: Chip[] | null };

/** Thread this visitor owns (member or guest), or null. */
export async function ownThread(threadId: number, who: Who): Promise<Thread | null> {
  if (who.kind === "member") return one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ? AND member_role = ? AND member_id = ?", [threadId, who.role, who.id]);
  if (!who.token) return null;
  return one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ? AND guest_token = ? AND member_id IS NULL", [threadId, who.token]);
}

export async function openThreadFor(topic: string, who: Who): Promise<Thread | null> {
  if (who.kind === "member")
    return one<Thread>("SELECT * FROM sky_chat_threads WHERE member_role = ? AND member_id = ? AND status <> 'closed' ORDER BY id DESC LIMIT 1", [who.role, who.id]).then((t) => t ?? null);
  if (!who.token) return null;
  return one<Thread>("SELECT * FROM sky_chat_threads WHERE guest_token = ? AND member_id IS NULL AND status <> 'closed' ORDER BY id DESC LIMIT 1", [who.token]);
}

export async function createThread(input: { topic: string; context: string | null; who: Who; guestToken?: string; name: string; phone: string | null; email: string | null }): Promise<number> {
  const team = await teamForTopic(input.topic);
  const m = input.who.kind === "member" ? input.who : null;
  const { insertId } = await exec(
    `INSERT INTO sky_chat_threads (topic, team, context, member_role, member_id, guest_token, name, phone, email, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
    [input.topic, team, input.context, m?.role ?? null, m?.id ?? null, m ? null : (input.guestToken ?? null), input.name, input.phone, input.email],
  );
  await core.introBot(tx, insertId);
  await notifyStaffNewChat(insertId);
  await emitEvent("chat.started", { threadId: insertId, topic: input.topic, team, guest: !m, ...(m ? { userRole: m.role, userId: m.id } : {}) }, m ? { role: m.role, id: m.id } : null); // AU
  return insertId;
}

/** Member message → stored, reopens a closed chat (re-routes it), counts unread for staff. */
export async function addMemberMessage(threadId: number, body: string) {
  await exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'member', ?)", [threadId, body]);
  await exec("UPDATE sky_chat_threads SET unread_staff = unread_staff + 1, last_message_at = NOW(), typing_member_at = NULL WHERE id = ?", [threadId]);
  await core.reopenThread(tx, threadId);
  await emitChatMessage(threadId, body); // AU: chat.message
}

/** AU: tells the automation engine a customer wrote in a chat (rules: unanswered nudges, AI draft / FAQ auto-reply …). Never throws. */
async function emitChatMessage(threadId: number, body: string) {
  try {
    const t = await one<{ topic: string; team: string; member_role: string | null; member_id: number | null; assigned_admin: number | null }>("SELECT topic, team, member_role, member_id, assigned_admin FROM sky_chat_threads WHERE id = ?", [threadId]);
    const m = await one<{ id: number | null }>("SELECT MAX(id) AS id FROM sky_chat_messages WHERE thread_id = ? AND sender = 'member'", [threadId]);
    if (!t) return;
    await emitEvent("chat.message", { threadId, messageId: m?.id ?? null, topic: t.topic, team: t.team, guest: !t.member_id, preview: body.slice(0, 140), assignedStaff: t.assigned_admin, ...(t.member_id ? { userRole: t.member_role, userId: t.member_id } : {}) }, t.member_id ? { role: t.member_role ?? "customer", id: t.member_id } : null);
  } catch {
    /* automation must never break chat */
  }
}

export async function addStaffMessage(threadId: number, staffId: number, body: string) {
  await exec("INSERT INTO sky_chat_messages (thread_id, sender, staff_id, body) VALUES (?, 'staff', ?, ?)", [threadId, staffId, body]);
  await exec("UPDATE sky_chat_threads SET unread_member = unread_member + 1, last_message_at = NOW(), typing_staff_at = NULL, first_staff_reply_at = COALESCE(first_staff_reply_at, NOW()) WHERE id = ?", [threadId]);
  await notifySupportReply(threadId, body); // NT: bell + push for a signed-in member (guests have no inbox)
}

type MsgRow = Omit<ChatMessage, "chips"> & { chips: string | null };
export async function messagesAfter(threadId: number, afterId: number): Promise<ChatMessage[]> {
  const rows = await query<MsgRow>(
    `SELECT m.id, m.sender, m.body, m.created_at, m.chips, TRIM(CONCAT_WS(' ', u.firstname, u.lastname)) AS staff_name
     FROM sky_chat_messages m LEFT JOIN users u ON u.id = m.staff_id
     WHERE m.thread_id = ? AND m.id > ? ORDER BY m.id LIMIT 200`,
    [threadId, afterId],
  );
  return rows.map((r) => {
    let chips: Chip[] | null = null;
    if (r.chips) {
      try {
        chips = JSON.parse(r.chips) as Chip[];
      } catch {
        chips = null;
      }
    }
    return { ...r, chips };
  });
}

/** What the customer's widget shows besides messages. */
export type CustomerView = {
  status: ThreadStatus;
  queue: { position: number; eta: string } | null;
  staff: { firstName: string } | null;
  staffTyping: boolean;
  seenUpTo: number;
  chipsOpen: boolean;
};
export async function customerView(t: Thread): Promise<CustomerView> {
  const fresh = await one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ?", [t.id]);
  const th = fresh ?? t;
  let queue: CustomerView["queue"] = null;
  if (th.status === "queued") {
    const position = await core.queuePosition({ query: (s, p) => query(s, p) as never, exec: (s, p) => exec(s, p) }, th.id);
    queue = { position, eta: queueEta(position) };
  }
  let staff: CustomerView["staff"] = null;
  if (th.status === "assigned" && th.assigned_admin) {
    const u = await one<{ firstname: string | null }>("SELECT firstname FROM users WHERE id = ?", [th.assigned_admin]);
    staff = { firstName: u?.firstname?.trim() || "Sky Brand team" };
  }
  const typing = th.typing_staff_at ? Date.now() - new Date(th.typing_staff_at.toString().replace(" ", "T")).getTime() < 6000 : false;
  return { status: th.status, queue, staff, staffTyping: typing && th.status === "assigned", seenUpTo: th.staff_read_msg_id, chipsOpen: !th.chips_used && th.topic === "general" };
}

/* ── Staff side ─────────────────────────────────────────────────────────────────────── */
export type StaffRow = { staff_id: number; name: string; status: "online" | "away" | "offline"; live: number; last_seen: string | null; max_chats: number; teams: string; open_count: number; today: number };

/** Everyone who has ever used the console, with live-ness and workload. */
export async function staffBoard(): Promise<StaffRow[]> {
  return query<StaffRow>(
    `SELECT p.staff_id, TRIM(CONCAT_WS(' ', u.firstname, u.lastname)) AS name, p.status, (${core.LIVE_SQL}) AS live, p.last_seen, p.max_chats, p.teams,
            (SELECT COUNT(*) FROM sky_chat_threads t WHERE t.assigned_admin = p.staff_id AND t.status = 'assigned') AS open_count,
            (SELECT COUNT(*) FROM sky_chat_threads t WHERE t.assigned_admin = p.staff_id AND t.assigned_at >= CURDATE()) AS today
     FROM staff_presence p LEFT JOIN users u ON u.id = p.staff_id WHERE p.staff_id < 900000
     ORDER BY live DESC, name`,
  );
}

export async function myPresence(staffId: number) {
  return one<{ status: "online" | "away" | "offline"; live: number; max_chats: number; teams: string }>(
    `SELECT p.status, (${core.LIVE_SQL}) AS live, p.max_chats, p.teams FROM staff_presence p WHERE p.staff_id = ?`,
    [staffId],
  );
}

export type AdminThread = Thread & { last_body: string | null; assigned_name: string | null; overdue: number };
export async function adminThreads(f: { view: "mine" | "queue" | "all" | "closed"; staffId: number; team?: string }): Promise<AdminThread[]> {
  const w: string[] = [];
  const p: unknown[] = [];
  if (f.view === "mine") (w.push("t.assigned_admin = ? AND t.status = 'assigned'"), p.push(f.staffId));
  else if (f.view === "queue") w.push("t.status = 'queued'");
  else if (f.view === "closed") w.push("t.status = 'closed'");
  else w.push("t.status <> 'closed'");
  if (f.team) (w.push("t.team = ?"), p.push(f.team));
  return query<AdminThread>(
    `SELECT t.*, (SELECT body FROM sky_chat_messages m WHERE m.thread_id = t.id AND m.sender IN ('member','staff') ORDER BY m.id DESC LIMIT 1) AS last_body,
            TRIM(CONCAT_WS(' ', u.firstname, u.lastname)) AS assigned_name, 0 AS overdue
     FROM sky_chat_threads t LEFT JOIN users u ON u.id = t.assigned_admin
     WHERE ${w.join(" AND ")} ORDER BY t.unread_staff > 0 DESC, t.last_message_at DESC LIMIT 200`,
    p,
  );
}

export async function adminQueueCounts(staffId: number) {
  const [r] = await query<{ mine: number; queue: number; all: number; unread: number }>(
    `SELECT SUM(assigned_admin = ? AND status = 'assigned') AS mine, SUM(status = 'queued') AS queue, SUM(status <> 'closed') AS \`all\`, SUM(status <> 'closed' AND unread_staff > 0) AS unread
     FROM sky_chat_threads`,
    [staffId],
  );
  return { mine: Number(r?.mine ?? 0), queue: Number(r?.queue ?? 0), all: Number(r?.all ?? 0), unread: Number(r?.unread ?? 0) };
}

export async function chatsTodayStats() {
  const [r] = await query<{ started: number; closed: number; waiting: number; avg_wait: number | null }>(
    `SELECT SUM(created_at >= CURDATE()) AS started, SUM(closed_at >= CURDATE()) AS closed, SUM(status = 'queued') AS waiting,
            AVG(CASE WHEN assigned_at >= CURDATE() THEN TIMESTAMPDIFF(SECOND, created_at, assigned_at) END) AS avg_wait FROM sky_chat_threads`,
  );
  return { started: Number(r?.started ?? 0), closed: Number(r?.closed ?? 0), waiting: Number(r?.waiting ?? 0), avgWait: r?.avg_wait == null ? null : Math.round(Number(r.avg_wait)) };
}

export type MemberInfo = { label: string; name: string | null; email: string | null; extra: string[] };
/** Customer panel for staff: who they are when signed in (role, id, plan…). Table/column names below are constants. */
export async function memberInfo(role: string | null, id: number | null): Promise<MemberInfo | null> {
  if (!role || !id) return null;
  const q1 = <T,>(sql: string) => one<T>(sql, [id]);
  switch (role) {
    case "entrepreneur": {
      const m = await q1<{ name: string; email: string; plan: string; end: string | null; biz: string | null }>("SELECT name, email, COALESCE(sky_plan, subscription_plan) AS plan, DATE_FORMAT(subscription_end_date, '%d %b %Y') AS end, business_name AS biz FROM eb_vendor_list WHERE id = ?");
      return m && { label: "Entrepreneur", name: m.name, email: m.email, extra: [`Plan: ${m.plan}${m.end ? ` (till ${m.end})` : ""}`, m.biz ? `Business: ${m.biz}` : ""].filter(Boolean) };
    }
    case "customer": {
      const m = await q1<{ name: string; email: string }>("SELECT TRIM(CONCAT_WS(' ', firstname, lastname)) AS name, email FROM client_list WHERE id = ?");
      return m && { label: "Shopper", name: m.name, email: m.email, extra: [] };
    }
    case "vendor": {
      const m = await q1<{ name: string; email: string }>("SELECT COALESCE(NULLIF(shop_owner, ''), shop_name) AS name, email FROM vendor_list WHERE id = ?");
      return m && { label: "B2B seller", name: m.name, email: m.email, extra: [] };
    }
    case "retailer": {
      const m = await q1<{ name: string; email: string; co: string | null }>("SELECT name, email, company_name AS co FROM b_vendor_list WHERE id = ?");
      return m && { label: "Retail seller", name: m.name, email: m.email, extra: m.co ? [`Company: ${m.co}`] : [] };
    }
    case "network": {
      const m = await q1<{ name: string; email: string }>("SELECT name, email FROM m_vendor_list WHERE id = ?");
      return m && { label: "Network member", name: m.name, email: m.email, extra: [] };
    }
    case "franchise": {
      const m = await q1<{ name: string; email: string }>("SELECT name, email FROM f_distributor_list WHERE id = ?");
      return m && { label: "Franchise", name: m.name, email: m.email, extra: [] };
    }
    default:
      return null;
  }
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

export const cannedReplies = () => query<{ id: number; title: string; body: string }>("SELECT id, title, body FROM sky_chat_canned WHERE is_active = 1 ORDER BY sort_order, id");
export const botMessages = () => query<{ msg_key: string; body: string; chips: string | null; is_active: number }>("SELECT msg_key, body, chips, is_active FROM sky_chat_bot_messages ORDER BY sort_order");
