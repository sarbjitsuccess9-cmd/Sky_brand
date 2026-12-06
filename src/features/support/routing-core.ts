// Live-chat routing engine. Plain SQL over an injected connection (no framework imports) so the server and
// scripts/chat-routing-test.mjs run the very same code. Docs: docs/modules/support.md → "Live chat routing".
import { chooseStaff, queueEta, type Candidate } from "./assign";

export type Db = {
  query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
  exec: (sql: string, params?: unknown[]) => Promise<{ affectedRows: number; insertId: number }>;
};
/** Runs fn inside ONE transaction (the server uses mysql2 getConnection; the test does too). */
export type Tx = <T>(fn: (db: Db) => Promise<T>) => Promise<T>;

export const LIVE_SECONDS = 60; // a staff member is live when online and seen within this many seconds
export const STALE_SECONDS = 120; // their chats are re-assigned after this many missed seconds
export const LIVE_SQL = `p.status = 'online' AND p.last_seen >= NOW() - INTERVAL ${LIVE_SECONDS} SECOND`;

type Thread = {
  id: number; topic: string; team: string; name: string; phone: string | null; member_role: string | null; member_id: number | null;
  status: "open" | "assigned" | "closed" | "queued"; assigned_admin: number | null; claimed: number; queue_since: string | null; callback_id: number | null;
};
type Pres = { staff_id: number; max_chats: number; teams: string; open_count: number; last_assigned: number | null };

export async function logEvent(db: Db, threadId: number, kind: string, staffId: number | null, detail?: string) {
  await db.exec("INSERT INTO sky_chat_events (thread_id, kind, staff_id, detail) VALUES (?, ?, ?, ?)", [threadId, kind, staffId, detail?.slice(0, 255) ?? null]);
}

/* ── Bot ─────────────────────────────────────────────────────────────────────────────── */
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => String(v[k] ?? ""));

/** Posts an editable bot message (sky_chat_bot_messages) into a thread. Returns false if that message is switched off. */
export async function botSay(db: Db, threadId: number, key: string, vars: Record<string, string | number> = {}): Promise<boolean> {
  const [m] = await db.query<{ body: string; chips: string | null }>("SELECT body, chips FROM sky_chat_bot_messages WHERE msg_key = ? AND is_active = 1", [key]);
  if (!m) return false;
  await db.exec("INSERT INTO sky_chat_messages (thread_id, sender, body, chips) VALUES (?, 'bot', ?, ?)", [threadId, fill(m.body, vars), m.chips]);
  await db.exec("UPDATE sky_chat_threads SET unread_member = unread_member + 1, last_message_at = NOW() WHERE id = ?", [threadId]);
  return true;
}

async function staffFirstName(db: Db, staffId: number): Promise<string> {
  const [u] = await db.query<{ firstname: string | null }>("SELECT firstname FROM users WHERE id = ?", [staffId]);
  return u?.firstname?.trim() || "A Sky Brand specialist";
}

/** Open hours in India time, from settings chat_open_hour / chat_close_hour (default 9–21). */
export async function chatHours(db: Db, now = new Date()): Promise<{ open: boolean; label: string }> {
  const rows = await db.query<{ key: string; value: string | null }>("SELECT `key`, `value` FROM settings WHERE `key` IN ('chat_open_hour','chat_close_hour')");
  const get = (k: string, d: number) => { const n = Number(rows.find((r) => r.key === k)?.value); return Number.isFinite(n) && n >= 0 && n <= 24 && rows.some((r) => r.key === k) ? n : d; };
  const o = get("chat_open_hour", 9), c = get("chat_close_hour", 21);
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  const f = (x: number) => `${x % 12 || 12} ${x >= 12 && x < 24 ? "PM" : "AM"}`;
  return { open: h >= o && h < c, label: `${f(o)} – ${f(c)}` };
}

/* ── Presence ────────────────────────────────────────────────────────────────────────── */
export async function heartbeat(db: Db, staffId: number) {
  await db.exec("INSERT INTO staff_presence (staff_id, status, last_seen) VALUES (?, 'offline', NOW()) ON DUPLICATE KEY UPDATE last_seen = NOW()", [staffId]);
}
export async function setPresence(db: Db, staffId: number, status: "online" | "away" | "offline") {
  await db.exec("INSERT INTO staff_presence (staff_id, status, last_seen) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE status = VALUES(status), last_seen = NOW()", [staffId, status]);
}

/* ── Assignment ──────────────────────────────────────────────────────────────────────── */
export type AssignResult = { result: "assigned" | "queued" | "skipped"; staffId?: number; overloaded?: boolean };

/**
 * Puts one thread with the right staff member. Must run inside a transaction (use `tx`): the thread row and every LIVE
 * staff_presence row are locked FOR UPDATE, so two simultaneous assignments can never both take the last free slot.
 */
export async function assignThread(tx: Tx, threadId: number, opts: { exclude?: number; announce?: boolean } = {}): Promise<AssignResult> {
  return tx(async (db) => {
    const [t] = await db.query<Thread>("SELECT * FROM sky_chat_threads WHERE id = ? FOR UPDATE", [threadId]);
    if (!t || t.status === "closed") return { result: "skipped" as const };
    if (t.assigned_admin && t.status === "assigned") return { result: "skipped" as const }; // already has an owner (reassign/transfer clear it first)

    const live = await db.query<Pres>(
      `SELECT p.staff_id, p.max_chats, p.teams, UNIX_TIMESTAMP(p.last_assigned_at) AS last_assigned,
              (SELECT COUNT(*) FROM sky_chat_threads x WHERE x.assigned_admin = p.staff_id AND x.status = 'assigned') AS open_count
       FROM staff_presence p WHERE ${LIVE_SQL} ORDER BY p.staff_id FOR UPDATE`,
    );
    const candidates: Candidate[] = live
      .filter((p) => p.staff_id !== opts.exclude)
      .map((p) => ({ staffId: p.staff_id, openCount: Number(p.open_count), max: p.max_chats, teams: p.teams.split(",").map((s) => s.trim()).filter(Boolean), lastAssignedAt: p.last_assigned ? Number(p.last_assigned) * 1000 : null }));
    // Staff holding the role that answers this team (sky_support_teams.role_key → staff_role_assignments) get first refusal.
    const [teamRow] = await db.query<{ role_key: string | null }>("SELECT role_key FROM sky_support_teams WHERE team_key = ?", [t.team]);
    const holders = teamRow?.role_key
      ? (await db.query<{ staff_id: number }>("SELECT staff_id FROM staff_role_assignments WHERE is_active = 1 AND role_key = ?", [teamRow.role_key])).map((r) => r.staff_id)
      : [];
    const pick = chooseStaff(candidates, t.team, holders);

    if (pick) {
      await db.exec("UPDATE sky_chat_threads SET assigned_admin = ?, status = 'assigned', assigned_at = NOW(), queue_since = NULL, overloaded = ?, claimed = 0 WHERE id = ?", [pick.staffId, pick.overloaded ? 1 : 0, threadId]);
      await db.exec("UPDATE staff_presence SET last_assigned_at = NOW() WHERE staff_id = ?", [pick.staffId]);
      await logEvent(db, threadId, pick.overloaded ? "overloaded" : "assigned", pick.staffId, pick.reason);
      await botSay(db, threadId, pick.overloaded ? "assigned_busy" : "assigned", { name: await staffFirstName(db, pick.staffId) });
      return { result: "assigned" as const, staffId: pick.staffId, overloaded: pick.overloaded };
    }

    // Nobody to take it. Keep it queued; if NOBODY is live at all, say so once and open a call-back.
    const wasQueued = t.status === "queued" && t.queue_since && !opts.announce;
    await db.exec("UPDATE sky_chat_threads SET status = 'queued', assigned_admin = NULL, queue_since = COALESCE(queue_since, NOW()), overloaded = 0 WHERE id = ?", [threadId]);
    if (!wasQueued) {
      await logEvent(db, threadId, "queued", null, `${live.length} live`);
      const pos = await queuePosition(db, threadId);
      const hours = await chatHours(db);
      if (!hours.open && live.length === 0) await botSay(db, threadId, "outside_hours", { hours: hours.label });
      else await botSay(db, threadId, "queue", { n: pos, eta: queueEta(pos) });
    }
    if (live.length === 0 && !t.callback_id) {
      const cb = await db.exec(
        "INSERT INTO sky_callback_requests (topic, team, context, member_role, member_id, name, phone, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [t.topic, t.team, `chat #${threadId}`, t.member_role, t.member_id, t.name, t.phone ?? "", "Live chat waiting — nobody was online. Call back."],
      );
      await db.exec("UPDATE sky_chat_threads SET callback_id = ? WHERE id = ?", [cb.insertId, threadId]);
      await logEvent(db, threadId, "callback", null, `callback #${cb.insertId}`);
      await botSay(db, threadId, "nobody_online");
    }
    return { result: "queued" as const };
  });
}

export async function queuePosition(db: Db, threadId: number): Promise<number> {
  const [r] = await db.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sky_chat_threads t, (SELECT queue_since qs, id FROM sky_chat_threads WHERE id = ?) me
     WHERE t.status = 'queued' AND (t.queue_since < me.qs OR (t.queue_since = me.qs AND t.id <= me.id))`,
    [threadId],
  );
  return Number(r?.n ?? 1) || 1;
}

/** Assigns queued threads (oldest first) while anyone can take them. */
export async function drainQueue(tx: Tx): Promise<number> {
  const ids = await tx((db) => db.query<{ id: number }>("SELECT id FROM sky_chat_threads WHERE status = 'queued' ORDER BY queue_since, id LIMIT 50"));
  let n = 0;
  for (const { id } of ids) if ((await assignThread(tx, id)).result === "assigned") n++;
  return n;
}

/** Threads held by staff who went offline or missed 2 minutes of heartbeats go back to the queue and are re-assigned. */
export async function reassignStale(tx: Tx): Promise<number> {
  const stuck = await tx((db) =>
    db.query<{ id: number; staff: number }>(
      `SELECT t.id, t.assigned_admin AS staff FROM sky_chat_threads t LEFT JOIN staff_presence p ON p.staff_id = t.assigned_admin
       WHERE t.status = 'assigned' AND (p.staff_id IS NULL OR p.status = 'offline' OR p.last_seen IS NULL OR p.last_seen < NOW() - INTERVAL ${STALE_SECONDS} SECOND)`,
    ),
  );
  for (const s of stuck) {
    await tx(async (db) => {
      await db.exec("UPDATE sky_chat_threads SET assigned_admin = NULL, claimed = 0, overloaded = 0, status = 'queued', queue_since = NOW() WHERE id = ? AND assigned_admin = ? AND status = 'assigned'", [s.id, s.staff]);
      await logEvent(db, s.id, "reassigned", s.staff, "staff went offline");
    });
    await assignThread(tx, s.id, { exclude: s.staff, announce: true });
  }
  return stuck.length;
}

/** Run on: staff status change, heartbeat, close, widget poll. */
export async function maintain(tx: Tx): Promise<void> {
  await reassignStale(tx);
  await drainQueue(tx);
}

/** A staff member explicitly picks a chat: they win over auto-assignment (even above their cap). */
export async function claimThread(tx: Tx, threadId: number, staffId: number): Promise<{ ok: boolean; error?: string }> {
  return tx(async (db) => {
    const [t] = await db.query<Thread>("SELECT * FROM sky_chat_threads WHERE id = ? FOR UPDATE", [threadId]);
    if (!t || t.status === "closed") return { ok: false, error: "This chat is closed." };
    if (t.assigned_admin === staffId && t.status === "assigned") return { ok: true };
    const was = t.assigned_admin;
    await db.exec("UPDATE sky_chat_threads SET assigned_admin = ?, claimed = 1, status = 'assigned', assigned_at = NOW(), queue_since = NULL, overloaded = 0 WHERE id = ?", [staffId, threadId]);
    await logEvent(db, threadId, "claimed", staffId, was ? `took over from #${was}` : "picked from queue");
    if (!was) await botSay(db, threadId, "assigned", { name: await staffFirstName(db, staffId) });
    return { ok: true };
  });
}

/** Hand a chat to another LIVE staff member, or back to a team (queued, never to the sender). */
export async function transferThread(tx: Tx, threadId: number, by: number, to: { staffId?: number; team?: string }): Promise<{ ok: boolean; error?: string }> {
  if (to.staffId) {
    return tx(async (db) => {
      const [p] = await db.query<{ staff_id: number }>(`SELECT p.staff_id FROM staff_presence p WHERE p.staff_id = ? AND ${LIVE_SQL} FOR UPDATE`, [to.staffId]);
      if (!p) return { ok: false, error: "That person isn't online right now." };
      const r = await db.exec("UPDATE sky_chat_threads SET assigned_admin = ?, claimed = 0, overloaded = 0, status = 'assigned', assigned_at = NOW() WHERE id = ? AND status <> 'closed'", [to.staffId, threadId]);
      if (!r.affectedRows) return { ok: false, error: "This chat is closed." };
      await logEvent(db, threadId, "transferred", by, `to staff ${to.staffId}`);
      await botSay(db, threadId, "assigned", { name: await staffFirstName(db, to.staffId!) });
      return { ok: true };
    });
  }
  if (!to.team) return { ok: false, error: "Choose a person or a team." };
  const moved = await tx(async (db) => {
    const r = await db.exec("UPDATE sky_chat_threads SET team = ?, assigned_admin = NULL, claimed = 0, overloaded = 0, status = 'queued', queue_since = NOW() WHERE id = ? AND status <> 'closed'", [to.team, threadId]);
    if (r.affectedRows) await logEvent(db, threadId, "transferred", by, `to team ${to.team}`);
    return r.affectedRows > 0;
  });
  if (!moved) return { ok: false, error: "This chat is closed." };
  await assignThread(tx, threadId, { exclude: by, announce: true });
  return { ok: true };
}

export async function closeThread(tx: Tx, threadId: number, by: number | null, note: string | null, tag: string | null): Promise<boolean> {
  const done = await tx(async (db) => {
    const r = await db.exec("UPDATE sky_chat_threads SET status = 'closed', closed_at = NOW(), unread_staff = 0, close_note = ?, close_tag = ? WHERE id = ? AND status <> 'closed'", [note?.slice(0, 500) || null, tag?.slice(0, 40) || null, threadId]);
    if (r.affectedRows) {
      await db.exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'system', 'This chat was closed. Write again any time — we reopen it instantly.')", [threadId]);
      await logEvent(db, threadId, "closed", by, tag ?? undefined);
    }
    return r.affectedRows > 0;
  });
  if (done) await drainQueue(tx); // a slot just freed up
  return done;
}

/** A customer writes into a closed chat → it goes through routing again as a fresh queued chat. */
export async function reopenThread(tx: Tx, threadId: number): Promise<void> {
  const re = await tx(async (db) => {
    const r = await db.exec("UPDATE sky_chat_threads SET status = 'queued', assigned_admin = NULL, claimed = 0, overloaded = 0, queue_since = NOW(), closed_at = NULL, callback_id = NULL WHERE id = ? AND status = 'closed'", [threadId]);
    if (r.affectedRows) await logEvent(db, threadId, "reopened", null);
    return r.affectedRows > 0;
  });
  if (re) await assignThread(tx, threadId);
}

/** Step 1 for a brand-new thread: greeting, plus quick-reply chips while the topic is still "general". */
export async function introBot(tx: Tx, threadId: number): Promise<void> {
  await tx(async (db) => {
    const [t] = await db.query<{ topic: string }>("SELECT topic FROM sky_chat_threads WHERE id = ?", [threadId]);
    await logEvent(db, threadId, "created", null, t?.topic);
    await botSay(db, threadId, "greeting");
    if (t?.topic === "general") await botSay(db, threadId, "ask_topic");
  });
}

/** Step 2, after the customer's first message: "connecting you…", then routing. */
export async function startRouting(tx: Tx, threadId: number): Promise<AssignResult> {
  await tx((db) => botSay(db, threadId, "connecting"));
  return assignThread(tx, threadId);
}

/** Customer tapped a chip: update topic/team, mark chips used, re-route if still waiting. */
export async function applyChip(tx: Tx, threadId: number, topic: string, team: string): Promise<void> {
  await tx(async (db) => {
    await db.exec("UPDATE sky_chat_threads SET topic = ?, team = ?, chips_used = 1 WHERE id = ? AND status <> 'closed'", [topic, team, threadId]);
    await logEvent(db, threadId, "topic", null, `${topic} → ${team}`);
  });
  const [t] = await tx((db) => db.query<{ status: string }>("SELECT status FROM sky_chat_threads WHERE id = ?", [threadId]));
  if (t?.status === "queued") await assignThread(tx, threadId);
}
