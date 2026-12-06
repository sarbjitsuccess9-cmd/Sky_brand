// Request engine: documentation, personal meetings, influencer, loans, call-backs … Plain SQL over the same Db/Tx as the chat
// engine (routing-core.ts) and the same capacity rule (assign.ts). Docs: docs/modules/support.md → "Contact registry".
import { chooseForRequest, norm, type ReqCandidate } from "./assign";
import { LIVE_SQL, type Db, type Tx } from "./routing-core";

export type NewRequest = {
  optionKey?: string | null; kind: string; topic: string; roleKey: string;
  requesterRole?: string | null; requesterId?: number | null;
  name: string; phone?: string | null; email?: string | null;
  mode?: "online" | "in_person" | "phone"; city?: string | null; preferredAt?: string | null; // "YYYY-MM-DD HH:MM:SS"
  details?: Record<string, unknown>; slaMinutes?: number; linkedTable?: string | null; linkedId?: number | null;
};
export type ReqAssign = { result: "assigned" | "queued" | "skipped"; staffId?: number; overloaded?: boolean };

export async function logRequestEvent(db: Db, requestId: number, kind: string, staffId: number | null, detail?: string) {
  await db.exec("INSERT INTO sky_request_events (request_id, kind, staff_id, detail) VALUES (?, ?, ?, ?)", [requestId, kind, staffId, detail?.slice(0, 500) ?? null]);
}

const hourIST = (now = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
const isoDayIST = (now = new Date()) => ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 })[new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }).format(now) as "Mon"] ?? 1;
/** Inside an availability window (India time)? NULL hours = always. */
export const inWindow = (start: number | null, end: number | null, days: string, now = new Date()) =>
  days.split(",").map(Number).includes(isoDayIST(now)) && (start == null || end == null || (hourIST(now) >= start && hourIST(now) < end));

/** Creates the request and immediately tries to assign it. */
export async function createRequest(tx: Tx, r: NewRequest): Promise<{ id: number } & ReqAssign> {
  const id = await tx(async (db) => {
    const sla = Math.max(5, Math.round(r.slaMinutes ?? 1440));
    const ins = await db.exec(
      `INSERT INTO sky_requests (option_key, kind, topic, role_key, requester_role, requester_id, name, phone, email, mode, city, preferred_at, details, sla_minutes, due_at, linked_table, linked_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW() + INTERVAL ? MINUTE, ?, ?, 'requested')`,
      [r.optionKey ?? null, r.kind, r.topic, r.roleKey, r.requesterRole ?? null, r.requesterId ?? null, r.name, r.phone ?? null, r.email ?? null, r.mode ?? "online", r.city ? norm(r.city) : null, r.preferredAt ?? null, r.details ? JSON.stringify(r.details) : null, sla, sla, r.linkedTable ?? null, r.linkedId ?? null],
    );
    await logRequestEvent(db, ins.insertId, "created", null, `${r.kind} · ${r.topic} → role ${r.roleKey}`);
    return ins.insertId;
  });
  return { id, ...(await assignRequest(tx, id)) };
}

/**
 * Gives a request to a staff member holding its role. Live staff only for "now" work (call-backs, chat-like); a meeting or
 * document request for later (preferred slot more than 2 h away, or documents) can go to any active role-holder.
 * Locks the request and the candidate rows (FOR UPDATE) so two requests never take the last free slot.
 */
export async function assignRequest(tx: Tx, id: number, opts: { exclude?: number } = {}): Promise<ReqAssign> {
  return tx(async (db) => {
    const [r] = await db.query<{ id: number; status: string; role_key: string; kind: string; mode: "online" | "in_person" | "phone"; city: string | null; queue_since: string | null; assigned_staff: number | null; later: number }>(
      "SELECT id, status, role_key, kind, mode, city, queue_since, assigned_staff, (preferred_at IS NOT NULL AND preferred_at > NOW() + INTERVAL 2 HOUR) AS later FROM sky_requests WHERE id = ? FOR UPDATE",
      [id],
    );
    if (!r || ["done", "cancelled"].includes(r.status) || (r.assigned_staff && r.status !== "requested")) return { result: "skipped" as const };
    const scheduled = Boolean(r.later) || ["request_form", "meeting"].includes(r.kind); // can wait for staff to come online
    const rows = await db.query<{ staff_id: number; max_open: number; cities: string | null; states: string | null; online_ok: number; hours_start: number | null; hours_end: number | null; days: string; open_count: number; last_assigned: number | null }>(
      `SELECT a.staff_id, a.max_open, a.cities, a.states, a.online_ok, a.hours_start, a.hours_end, a.days,
              (SELECT COUNT(*) FROM sky_requests x WHERE x.assigned_staff = a.staff_id AND x.role_key = a.role_key AND x.status IN ('assigned','in_progress')) AS open_count,
              (SELECT UNIX_TIMESTAMP(MAX(y.assigned_at)) FROM sky_requests y WHERE y.assigned_staff = a.staff_id) AS last_assigned
       FROM staff_role_assignments a LEFT JOIN staff_presence p ON p.staff_id = a.staff_id
       WHERE a.is_active = 1 AND a.role_key = ? ${scheduled ? "" : `AND ${LIVE_SQL}`} ORDER BY a.staff_id FOR UPDATE`,
      [r.role_key],
    );
    const split = (s: string | null) => (s ?? "").split(",").map(norm).filter(Boolean);
    const candidates: ReqCandidate[] = rows
      .filter((a) => a.staff_id !== opts.exclude && (scheduled || inWindow(a.hours_start, a.hours_end, a.days)))
      .map((a) => ({ staffId: a.staff_id, openCount: Number(a.open_count), max: a.max_open, cities: split(a.cities), states: split(a.states), onlineOk: Boolean(a.online_ok), lastAssignedAt: a.last_assigned ? Number(a.last_assigned) * 1000 : null }));
    const pick = chooseForRequest(candidates, { mode: r.mode, city: r.city });
    if (pick) {
      await db.exec("UPDATE sky_requests SET assigned_staff = ?, status = 'assigned', assigned_at = NOW(), queue_since = NULL, overloaded = ? WHERE id = ?", [pick.staffId, pick.overloaded ? 1 : 0, id]);
      await logRequestEvent(db, id, pick.overloaded ? "overloaded" : "assigned", pick.staffId, pick.reason);
      return { result: "assigned" as const, staffId: pick.staffId, overloaded: pick.overloaded };
    }
    if (!r.queue_since) {
      await db.exec("UPDATE sky_requests SET queue_since = NOW(), status = 'requested', assigned_staff = NULL WHERE id = ?", [id]);
      await logRequestEvent(db, id, "queued", null, `${candidates.length} candidates for role ${r.role_key}${r.mode === "in_person" ? ` in ${r.city ?? "?"}` : ""}`);
    }
    return { result: "queued" as const };
  });
}

/** Assigns waiting requests (oldest first) whenever a matching staff member becomes available. */
export async function drainRequests(tx: Tx): Promise<number> {
  const ids = await tx((db) => db.query<{ id: number }>("SELECT id FROM sky_requests WHERE status = 'requested' AND assigned_staff IS NULL ORDER BY queue_since, id LIMIT 100"));
  let n = 0;
  for (const { id } of ids) if ((await assignRequest(tx, id)).result === "assigned") n++;
  return n;
}

/** Staff takes a request (even over their cap) — or an admin reassigns it. */
export async function claimRequest(tx: Tx, id: number, staffId: number, by: number | null = staffId): Promise<{ ok: boolean; error?: string }> {
  return tx(async (db) => {
    const [r] = await db.query<{ status: string; assigned_staff: number | null }>("SELECT status, assigned_staff FROM sky_requests WHERE id = ? FOR UPDATE", [id]);
    if (!r || ["done", "cancelled"].includes(r.status)) return { ok: false, error: "This request is closed." };
    await db.exec("UPDATE sky_requests SET assigned_staff = ?, status = IF(status = 'requested', 'assigned', status), assigned_at = NOW(), queue_since = NULL, overloaded = 0 WHERE id = ?", [staffId, id]);
    await logRequestEvent(db, id, r.assigned_staff ? "reassigned" : "claimed", by, `to staff ${staffId}`);
    return { ok: true };
  });
}

export async function setRequestStatus(tx: Tx, id: number, status: "in_progress" | "done" | "cancelled" | "assigned", by: number | null, note?: string | null): Promise<boolean> {
  const done = await tx(async (db) => {
    const closing = status === "done" || status === "cancelled";
    const r = await db.exec(
      `UPDATE sky_requests SET status = ?, closed_at = ${closing ? "NOW()" : "NULL"}, resolution = COALESCE(?, resolution) WHERE id = ? AND status NOT IN ('done','cancelled')`,
      [status, note?.slice(0, 500) || null, id],
    );
    if (r.affectedRows) await logRequestEvent(db, id, "status", by, `${status}${note ? ` — ${note}` : ""}`);
    return r.affectedRows > 0;
  });
  if (done && (status === "done" || status === "cancelled")) await drainRequests(tx); // a slot freed up
  return done;
}
