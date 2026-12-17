import "server-only";
import { exec, one, query } from "@/lib/db";
import { allowShared } from "@/lib/rateLimit";
import { getSession, type Role } from "@/lib/session";
import { encryptSecret } from "@/features/gateways/crypto";
import { isBusinessRole } from "@/features/privacy/contact";
import { partyInfo, partyKey } from "@/features/privacy/parties";
import { redactContacts, SAFETY_NOTICE } from "@/features/privacy/redact";
import { CHAT_ROLES, type Attachment, type ChatMessage, type ChatRole, type PollResult, type ThreadRow } from "./types";
import { notifyChatMessage } from "@/features/notifications/events";
import { markThreadNotificationRead } from "@/features/notifications/queries";

// Recorded business chat. Every message is stored (biz_messages); contact details typed into one are replaced for the
// people in the thread and kept, encrypted, for Sky staff. Nothing here trusts a browser-sent identity: callers pass the session party.

export type Party = { role: Role; id: number };
type ThreadDb = {
  id: number; a_role: string; a_id: number; b_role: string; b_id: number; context_type: string; context_ref: string; context_label: string | null;
  status: "open" | "closed"; staff_joined: number; flags: number; last_message_at: string | null; last_message_preview: string | null; created_at: string;
};

export const isChatRole = (r: string): r is ChatRole => (CHAT_ROLES as readonly string[]).includes(r);

/** The signed-in party (never admin) or null. */
export async function sessionParty(): Promise<Party | null> {
  const s = await getSession();
  return s && isChatRole(s.role) ? { role: s.role, id: s.uid } : null;
}

export function inboxHref(role: string, threadId?: number): string {
  const base = role === "pro" ? "/pro/messages" : role === "entrepreneur" ? "/engine/messages" : role === "vendor" || role === "retailer" ? "/seller/messages" : "/account/messages";
  return threadId ? `${base}?t=${threadId}` : base;
}

const sameParty = (a: Party, role: string, id: number) => a.role === role && a.id === id;
const otherSide = (t: ThreadDb, me: Party): { role: string; id: number } => (sameParty(me, t.a_role, t.a_id) ? { role: t.b_role, id: t.b_id } : { role: t.a_role, id: t.a_id });

export async function getThread(id: number): Promise<ThreadDb | null> {
  return one<ThreadDb>("SELECT * FROM biz_threads WHERE id = ?", [id]);
}

/** The thread if `me` is one of its two sides, else null. */
export async function threadFor(me: Party, id: number): Promise<ThreadDb | null> {
  const t = await getThread(Number(id));
  return t && (sameParty(me, t.a_role, t.a_id) || sameParty(me, t.b_role, t.b_id)) ? t : null;
}

export async function isBlockedEitherWay(a: { role: string; id: number }, b: { role: string; id: number }): Promise<boolean> {
  const r = await one<{ n: number }>(
    "SELECT 1 AS n FROM biz_blocks WHERE (blocker_role = ? AND blocker_id = ? AND blocked_role = ? AND blocked_id = ?) OR (blocker_role = ? AND blocker_id = ? AND blocked_role = ? AND blocked_id = ?) LIMIT 1",
    [a.role, a.id, b.role, b.id, b.role, b.id, a.role, a.id],
  );
  return !!r;
}

// ── Open / find a thread ────────────────────────────────────────────────────────────────────
export type OpenInput = { me: Party; target: Party; contextType?: string; contextRef?: string; contextLabel?: string | null };

/**
 * The one way two accounts start talking. Finds the thread for (pair, contextType, contextRef) or creates it.
 * Customers may open threads with businesses ("Ask the seller"); businesses may open threads with each other; a business never
 * opens a thread with a customer (it replies inside the customer's).
 */
export async function openBusinessThread(i: OpenInput): Promise<{ ok: true; threadId: number; created: boolean } | { ok: false; error: string }> {
  const { me, target } = i;
  const type = /^[a-z_]{1,20}$/.test(i.contextType ?? "") ? i.contextType! : "direct";
  const ref = String(i.contextRef ?? "").slice(0, 60);
  if (!isChatRole(me.role) || !isChatRole(target.role)) return { ok: false, error: "You can't message this account." };
  if (sameParty(me, target.role, target.id)) return { ok: false, error: "That's you." };
  if (me.role === "customer" && target.role === "customer") return { ok: false, error: "You can message businesses." };
  const exists = await partyInfo([target]);
  if (!exists.has(partyKey(target.role, target.id))) return { ok: false, error: "We couldn't find that business." };
  if (await isBlockedEitherWay(me, target)) return { ok: false, error: "This conversation isn't available." };

  const find = () =>
    one<{ id: number }>(
      `SELECT id FROM biz_threads WHERE context_type = ? AND context_ref = ? AND
         ((a_role = ? AND a_id = ? AND b_role = ? AND b_id = ?) OR (a_role = ? AND a_id = ? AND b_role = ? AND b_id = ?)) LIMIT 1`,
      [type, ref, me.role, me.id, target.role, target.id, target.role, target.id, me.role, me.id],
    );
  const have = await find();
  if (have) return { ok: true, threadId: have.id, created: false };
  if (isBusinessRole(me.role) && target.role === "customer") return { ok: false, error: "Reply inside the customer's message — you can't start one." };
  if (!await allowShared(`biz-open:${me.role}:${me.id}`, 30, 60 * 60_000)) return { ok: false, error: "You've started a lot of conversations — try again in a little while." };
  const r = await exec(
    `INSERT IGNORE INTO biz_threads (a_role, a_id, b_role, b_id, context_type, context_ref, context_label, created_by_role, created_by_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [me.role, me.id, target.role, target.id, type, ref, i.contextLabel ? String(i.contextLabel).slice(0, 160) : null, me.role, me.id],
  );
  const id = r.insertId || (await find())?.id;
  return id ? { ok: true, threadId: id, created: !!r.insertId } : { ok: false, error: "Couldn't open the conversation." };
}

// ── Messages ────────────────────────────────────────────────────────────────────────────────
type MsgDb = { id: number; sender_role: string; sender_id: number; body: string; flagged: number; flag_reason: string | null; attachments: string | null; created_at: string; read_at: string | null };

const parseAtt = (s: string | null): Attachment[] => {
  try {
    const v: unknown = s ? JSON.parse(s) : [];
    return Array.isArray(v) ? (v as Attachment[]).filter((a) => a && typeof a.url === "string") : [];
  } catch {
    return [];
  }
};

async function toMessages(rows: MsgDb[], me: Party): Promise<ChatMessage[]> {
  const names = await partyInfo(rows.map((r) => ({ role: r.sender_role, id: r.sender_id })));
  return rows.map((r) => ({
    id: r.id,
    mine: sameParty(me, r.sender_role, r.sender_id),
    from: sameParty(me, r.sender_role, r.sender_id) ? "me" : r.sender_role === "admin" ? "staff" : "them",
    senderName: names.get(partyKey(r.sender_role, r.sender_id))?.name ?? "Sky member",
    body: r.body,
    attachments: parseAtt(r.attachments),
    created_at: r.created_at,
    hidden: !!r.flagged && /(?:phone|email|link|social|handle)/.test(r.flag_reason ?? ""),
  }));
}

/** Store one message. `sender` is the session party (or role "admin" for staff joining a thread). */
export async function postMessage(i: { threadId: number; sender: Party; body: string; attachments?: Attachment[] }): Promise<
  { ok: true; message: ChatMessage; notice?: string } | { ok: false; error: string }
> {
  const staff = i.sender.role === "admin";
  const t = await getThread(i.threadId);
  if (!t || (!staff && !(sameParty(i.sender, t.a_role, t.a_id) || sameParty(i.sender, t.b_role, t.b_id)))) return { ok: false, error: "Conversation not found." };
  if (t.status === "closed" && !staff) return { ok: false, error: "This conversation is closed." };
  if (!staff) {
    if (await isBlockedEitherWay({ role: t.a_role, id: t.a_id }, { role: t.b_role, id: t.b_id })) return { ok: false, error: "This message couldn't be delivered." };
    if (!await allowShared(`biz-msg:${i.sender.role}:${i.sender.id}`, 40, 60_000)) return { ok: false, error: "Slow down a little — too many messages in a minute." };
  }
  const raw = String(i.body ?? "").trim().slice(0, 2000);
  const att = i.attachments ?? [];
  if (!raw && !att.length) return { ok: false, error: "Write a message first." };

  const red = staff ? { text: raw, redacted: false, kinds: [] as string[] } : redactContacts(raw);
  const r = await exec(
    "INSERT INTO biz_messages (thread_id, sender_role, sender_id, body, original_enc, flagged, flag_reason, attachments) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [t.id, i.sender.role, i.sender.id, red.text, red.redacted ? encryptSecret(raw) : null, red.redacted ? 1 : 0, red.redacted ? red.kinds.join(",").slice(0, 120) : null, att.length ? JSON.stringify(att) : null],
  );
  const preview = (red.text || (att.length ? "Attachment" : "")).slice(0, 160);
  await exec(
    "UPDATE biz_threads SET last_message_at = NOW(), last_message_preview = ?, flags = flags + ?, staff_joined = IF(?, 1, staff_joined) WHERE id = ?",
    [preview, red.redacted ? 1 : 0, staff ? 1 : 0, t.id],
  );
  await exec("UPDATE biz_thread_members SET typing_at = NULL WHERE thread_id = ? AND party_role = ? AND party_id = ?", [t.id, i.sender.role, i.sender.id]);
  const row = await one<MsgDb>("SELECT id, sender_role, sender_id, body, flagged, flag_reason, attachments, created_at, read_at FROM biz_messages WHERE id = ?", [r.insertId]);
  const [message] = await toMessages([row!], i.sender);
  await notifyChatMessage(t.id, i.sender, red.text); // NT: bell/push for the other side — always the redacted text
  return { ok: true, message: message!, notice: red.redacted ? SAFETY_NOTICE : undefined };
}

/** A line from "Sky" inside a thread (e.g. "A customer asked for an urgent call"). Stored as staff-less system text from the target's side is not allowed — it is posted as the Sky team. */
export async function postSkyNotice(threadId: number, body: string) {
  await exec("INSERT INTO biz_messages (thread_id, sender_role, sender_id, body) VALUES (?, 'admin', 0, ?)", [threadId, body.slice(0, 500)]);
  await exec("UPDATE biz_threads SET last_message_at = NOW(), last_message_preview = ? WHERE id = ?", [body.slice(0, 160), threadId]);
}

/** New messages after `afterId` (all of the last 100 when 0), marks the other side's messages read, reports typing + "seen". */
export async function pollThread(me: Party, threadId: number, afterId: number, typing?: boolean): Promise<PollResult> {
  const t = await threadFor(me, threadId);
  if (!t) return { ok: false, error: "Conversation not found.", messages: [], seenUpTo: 0, typing: false };
  if (typing) {
    await exec(
      "INSERT INTO biz_thread_members (thread_id, party_role, party_id, typing_at, last_seen_at) VALUES (?, ?, ?, NOW(), NOW()) ON DUPLICATE KEY UPDATE typing_at = NOW(), last_seen_at = NOW()",
      [t.id, me.role, me.id],
    );
  } else {
    await exec(
      "INSERT INTO biz_thread_members (thread_id, party_role, party_id, last_seen_at) VALUES (?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE last_seen_at = NOW()",
      [t.id, me.role, me.id],
    );
  }
  await exec("UPDATE biz_messages SET read_at = NOW() WHERE thread_id = ? AND read_at IS NULL AND NOT (sender_role = ? AND sender_id = ?)", [t.id, me.role, me.id]);
  await markThreadNotificationRead(me, `biz:${t.id}`);
  const rows = await query<MsgDb>(
    afterId > 0
      ? "SELECT id, sender_role, sender_id, body, flagged, flag_reason, attachments, created_at, read_at FROM biz_messages WHERE thread_id = ? AND id > ? ORDER BY id LIMIT 200"
      : "SELECT * FROM (SELECT id, sender_role, sender_id, body, flagged, flag_reason, attachments, created_at, read_at FROM biz_messages WHERE thread_id = ? AND id > ? ORDER BY id DESC LIMIT 100) x ORDER BY id",
    [t.id, afterId],
  );
  const seen = await one<{ m: number | null }>("SELECT MAX(id) AS m FROM biz_messages WHERE thread_id = ? AND sender_role = ? AND sender_id = ? AND read_at IS NOT NULL", [t.id, me.role, me.id]);
  const typ = await one<{ n: number }>(
    "SELECT 1 AS n FROM biz_thread_members WHERE thread_id = ? AND NOT (party_role = ? AND party_id = ?) AND typing_at > DATE_SUB(NOW(), INTERVAL 6 SECOND) LIMIT 1",
    [t.id, me.role, me.id],
  );
  const row = (await listThreads(me, { only: t.id }))[0];
  return {
    ok: true,
    messages: await toMessages(rows, me),
    seenUpTo: Number(seen?.m ?? 0),
    typing: !!typ,
    thread: row && { id: row.id, other: row.other, label: row.label, muted: row.muted, iBlocked: row.iBlocked, closed: row.closed, staffJoined: row.staffJoined, contextType: row.contextType },
  };
}

// ── Inbox ───────────────────────────────────────────────────────────────────────────────────
export async function listThreads(me: Party, o: { q?: string; only?: number } = {}): Promise<ThreadRow[]> {
  const rows = await query<ThreadDb & { unread: number; muted: number | null }>(
    `SELECT t.*, (SELECT COUNT(*) FROM biz_messages m WHERE m.thread_id = t.id AND m.read_at IS NULL AND NOT (m.sender_role = ? AND m.sender_id = ?)) AS unread, tm.muted
     FROM biz_threads t LEFT JOIN biz_thread_members tm ON tm.thread_id = t.id AND tm.party_role = ? AND tm.party_id = ?
     WHERE ((t.a_role = ? AND t.a_id = ?) OR (t.b_role = ? AND t.b_id = ?)) ${o.only ? "AND t.id = ?" : ""}
     ORDER BY COALESCE(t.last_message_at, t.created_at) DESC LIMIT 100`,
    [me.role, me.id, me.role, me.id, me.role, me.id, me.role, me.id, ...(o.only ? [o.only] : [])],
  );
  if (!rows.length) return [];
  const others = rows.map((t) => otherSide(t, me));
  const names = await partyInfo(others);
  const blocks = await query<{ blocked_role: string; blocked_id: number }>("SELECT blocked_role, blocked_id FROM biz_blocks WHERE blocker_role = ? AND blocker_id = ?", [me.role, me.id]);
  const blocked = new Set(blocks.map((b) => partyKey(b.blocked_role, b.blocked_id)));
  let out = rows.map((t, i): ThreadRow => {
    const o2 = others[i]!;
    const info = names.get(partyKey(o2.role, o2.id));
    return {
      id: t.id,
      other: { role: o2.role, id: o2.id, name: info?.name ?? "Sky member", city: info?.city ?? null },
      label: t.context_label,
      contextType: t.context_type,
      unread: Number(t.unread),
      muted: !!t.muted,
      iBlocked: blocked.has(partyKey(o2.role, o2.id)),
      closed: t.status === "closed",
      staffJoined: !!t.staff_joined,
      lastAt: t.last_message_at,
      preview: t.last_message_preview,
    };
  });
  const q = o.q?.trim().toLowerCase();
  if (q) {
    const hit = await query<{ thread_id: number }>(
      `SELECT DISTINCT thread_id FROM biz_messages WHERE thread_id IN (${rows.map(() => "?").join(",")}) AND body LIKE ?`,
      [...rows.map((r) => r.id), `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`],
    );
    const ids = new Set(hit.map((h) => h.thread_id));
    out = out.filter((t) => ids.has(t.id) || t.other.name.toLowerCase().includes(q) || (t.label ?? "").toLowerCase().includes(q));
  }
  return out;
}

/** Unread messages across un-muted threads — for the nav badge. */
export async function unreadBizCount(me: Party): Promise<number> {
  const r = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM biz_messages m JOIN biz_threads t ON t.id = m.thread_id
     LEFT JOIN biz_thread_members tm ON tm.thread_id = t.id AND tm.party_role = ? AND tm.party_id = ?
     WHERE m.read_at IS NULL AND NOT (m.sender_role = ? AND m.sender_id = ?) AND COALESCE(tm.muted, 0) = 0
       AND ((t.a_role = ? AND t.a_id = ?) OR (t.b_role = ? AND t.b_id = ?))`,
    [me.role, me.id, me.role, me.id, me.role, me.id, me.role, me.id],
  );
  return Number(r?.n ?? 0);
}

// ── Mute / block / report ───────────────────────────────────────────────────────────────────
export async function setMuted(me: Party, threadId: number, muted: boolean) {
  const t = await threadFor(me, threadId);
  if (!t) return false;
  await exec(
    "INSERT INTO biz_thread_members (thread_id, party_role, party_id, muted) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE muted = VALUES(muted)",
    [t.id, me.role, me.id, muted ? 1 : 0],
  );
  return true;
}

export async function setBlocked(me: Party, threadId: number, blocked: boolean, reason?: string) {
  const t = await threadFor(me, threadId);
  if (!t) return false;
  const o = otherSide(t, me);
  if (blocked) await exec("INSERT IGNORE INTO biz_blocks (blocker_role, blocker_id, blocked_role, blocked_id, reason) VALUES (?, ?, ?, ?, ?)", [me.role, me.id, o.role, o.id, reason?.slice(0, 300) || null]);
  else await exec("DELETE FROM biz_blocks WHERE blocker_role = ? AND blocker_id = ? AND blocked_role = ? AND blocked_id = ?", [me.role, me.id, o.role, o.id]);
  return true;
}

export async function reportThread(me: Party, threadId: number, reason: string, messageId?: number) {
  const t = await threadFor(me, threadId);
  if (!t) return false;
  await exec("INSERT INTO biz_reports (thread_id, message_id, reporter_role, reporter_id, reason) VALUES (?, ?, ?, ?, ?)", [t.id, messageId || null, me.role, me.id, reason.slice(0, 300)]);
  await exec("UPDATE biz_threads SET flags = flags + 1 WHERE id = ?", [t.id]);
  return true;
}
