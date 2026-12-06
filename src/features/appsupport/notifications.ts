import "server-only";
import { exec, one, query } from "@/lib/db";

// sky_notifications (migration 078): the in-app inbox. Written by sendPush() (push.ts); read by /api/v1/notifications.
export type Notification = { id: number; topic: string; title: string; body: string; link: string; read: boolean; created_at: string };
type Row = Omit<Notification, "read"> & { read_at: string | null };
const map = ({ read_at, ...r }: Row): Notification => ({ ...r, read: read_at != null });

export async function listNotifications(who: { role: string; id: number }, o: { limit: number; offset: number; unreadOnly?: boolean }) {
  const where = `user_role = ? AND user_id = ?${o.unreadOnly ? " AND read_at IS NULL" : ""}`;
  const [rows, total] = await Promise.all([
    query<Row>(`SELECT id, topic, title, body, link, read_at, created_at FROM sky_notifications WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, [who.role, who.id, o.limit, o.offset]),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_notifications WHERE ${where}`, [who.role, who.id]),
  ]);
  return { items: rows.map(map), total: Number(total?.n ?? 0) };
}

export async function unreadCount(who: { role: string; id: number }): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_notifications WHERE user_role = ? AND user_id = ? AND read_at IS NULL", [who.role, who.id]);
  return Number(r?.n ?? 0);
}

/** ids omitted → mark everything read. */
export async function markRead(who: { role: string; id: number }, ids?: number[]) {
  if (ids && !ids.length) return 0;
  const idSql = ids ? ` AND id IN (${ids.map(() => "?").join(",")})` : "";
  const r = await exec(`UPDATE sky_notifications SET read_at = NOW() WHERE user_role = ? AND user_id = ? AND read_at IS NULL${idSql}`, [who.role, who.id, ...(ids ?? [])]);
  return r.affectedRows;
}
