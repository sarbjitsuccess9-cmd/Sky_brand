import "server-only";
import { one, query } from "@/lib/db";
import { recipientsFor } from "../recipients";
import { TEMPLATE_DEFAULTS, type TemplateDef } from "../templates";

export type LogFilter = { status?: string; channel?: string; topic?: string; q?: string; broadcast?: number; page?: number };
export type LogRow = { id: number; notification_id: number | null; broadcast_id: number | null; user_role: string; user_id: number; topic: string; channel: string; status: string; reason: string | null; title: string | null; created_at: string; name?: string };
export const LOG_PAGE = 30;

function logWhere(f: LogFilter) {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.status && ["queued", "sent", "failed", "skipped", "suppressed"].includes(f.status)) { w.push("status = ?"); p.push(f.status); }
  if (f.channel && ["inbox", "push", "email", "whatsapp", "sms"].includes(f.channel)) { w.push("channel = ?"); p.push(f.channel); }
  if (f.topic) { w.push("topic = ?"); p.push(f.topic); }
  if (f.broadcast) { w.push("broadcast_id = ?"); p.push(f.broadcast); }
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    const m = /^(\w+)#?(\d+)$/.exec(f.q);
    w.push(m ? "((user_role = ? AND user_id = ?) OR title LIKE ?)" : "(title LIKE ? OR reason LIKE ? OR user_role LIKE ?)");
    p.push(...(m ? [m[1], Number(m[2]), like] : [like, like, like]));
  }
  return { sql: w.join(" AND "), params: p };
}

export async function listLog(f: LogFilter, limit = LOG_PAGE): Promise<{ rows: LogRow[]; total: number }> {
  const { sql, params } = logWhere(f);
  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    query<LogRow>(`SELECT id, notification_id, broadcast_id, user_role, user_id, topic, channel, status, reason, title, created_at FROM sky_notification_log WHERE ${sql} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_notification_log WHERE ${sql}`, params),
  ]);
  const names = await recipientsFor(rows.map((r) => ({ role: r.user_role, id: r.user_id })));
  for (const r of rows) r.name = names.get(`${r.user_role}:${r.user_id}`)?.name;
  return { rows, total: Number(total?.n ?? 0) };
}

/** Same filters, up to `max` rows, for the CSV export. */
export async function exportLog(f: LogFilter, max = 20000): Promise<LogRow[]> {
  const { sql, params } = logWhere(f);
  return query<LogRow>(`SELECT id, notification_id, broadcast_id, user_role, user_id, topic, channel, status, reason, title, created_at FROM sky_notification_log WHERE ${sql} ORDER BY id DESC LIMIT ?`, [...params, max]);
}

export async function logStats() {
  const [byStatus, stored, unread, queued] = await Promise.all([
    query<{ channel: string; status: string; n: number }>("SELECT channel, status, COUNT(*) AS n FROM sky_notification_log WHERE created_at > NOW() - INTERVAL 24 HOUR GROUP BY channel, status"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_notifications WHERE created_at > NOW() - INTERVAL 24 HOUR"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_notifications WHERE read_at IS NULL"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_notification_log WHERE status = 'queued'"),
  ]);
  const get = (c: string, s: string) => Number(byStatus.find((r) => r.channel === c && r.status === s)?.n ?? 0);
  return {
    stored24h: Number(stored?.n ?? 0),
    unreadTotal: Number(unread?.n ?? 0),
    queued: Number(queued?.n ?? 0),
    pushSent: get("push", "sent"), pushFailed: get("push", "failed"), pushSkipped: get("push", "skipped"),
    emailSent: get("email", "sent"), emailFailed: get("email", "failed"), emailSkipped: get("email", "skipped"),
    failed: byStatus.filter((r) => r.status === "failed").reduce((n, r) => n + Number(r.n), 0),
  };
}

export type TemplateView = TemplateDef & { rows: { lang: string; title: string; body: string; link: string; email_subject: string | null; is_enabled: number }[] };
export async function templatesForAdmin(): Promise<TemplateView[]> {
  const rows = await query<{ tpl_key: string; lang: string; title: string; body: string; link: string; email_subject: string | null; is_enabled: number }>(
    "SELECT tpl_key, lang, title, body, link, email_subject, is_enabled FROM sky_notification_templates ORDER BY tpl_key, lang",
  ).catch(() => []);
  return TEMPLATE_DEFAULTS.map((d) => ({ ...d, rows: rows.filter((r) => r.tpl_key === d.key) }));
}
