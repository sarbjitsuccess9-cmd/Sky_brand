import "server-only";
import { exec, query } from "@/lib/db";
import { emailjsEnabled } from "@/features/email/emailjs";
import { emailReminder } from "./notify";
import type { Registration } from "./queries";

// Reminder emails: 24h and 1h before an event. Safe to run as often as you like (each registration can only be
// claimed once per kind). Driven by scripts/webinar-reminders.mjs; not scheduled automatically.
type Due = Pick<Registration, "id" | "name" | "email" | "token"> & { slug: string; title: string; starts_at: string; mode: string; city: string | null; venue: string | null; join_url: string | null };

const BASE = `SELECT r.id, r.name, r.email, r.token, w.slug, w.title, w.starts_at, w.mode, w.city, w.venue, w.join_url
  FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id
  WHERE w.status = 'published' AND r.status = 'registered' AND r.pay_status <> 'pending'`;

export async function runReminders(opts: { dry?: boolean; markUnsent?: boolean } = {}) {
  const result = { "24h": { due: 0, sent: 0 }, "1h": { due: 0, sent: 0 } };
  const kinds = [
    { kind: "24h" as const, col: "reminder_24h_at", extra: "AND w.starts_at > UTC_TIMESTAMP() + INTERVAL 2 HOUR AND w.starts_at <= UTC_TIMESTAMP() + INTERVAL 24 HOUR AND TIMESTAMPDIFF(HOUR, r.created_at, w.starts_at) >= 24" },
    { kind: "1h" as const, col: "reminder_1h_at", extra: "AND w.starts_at > UTC_TIMESTAMP() AND w.starts_at <= UTC_TIMESTAMP() + INTERVAL 90 MINUTE" },
  ];
  for (const { kind, col, extra } of kinds) {
    const due = await query<Due>(`${BASE} AND r.${col} IS NULL ${extra} ORDER BY w.starts_at, r.id LIMIT 2000`);
    result[kind].due = due.length;
    for (const d of due) {
      if (opts.dry) {
        console.log(`[dry] ${kind} reminder → ${d.email} for "${d.title}"`);
        continue;
      }
      // Claim first so two runs at once can never double-send.
      const claim = await exec(`UPDATE webinar_registrations SET ${col} = UTC_TIMESTAMP() WHERE id = ? AND ${col} IS NULL`, [d.id]);
      if (!claim.affectedRows) continue;
      const r = await emailReminder(d, d, kind);
      if (r.sent || (!emailjsEnabled() && opts.markUnsent)) result[kind].sent++;
      else await exec(`UPDATE webinar_registrations SET ${col} = NULL WHERE id = ?`, [d.id]); // try again on the next run
    }
  }
  return result;
}
