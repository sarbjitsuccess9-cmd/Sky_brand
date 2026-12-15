import "server-only";
import { exec, one, query } from "@/lib/db";
import { notify } from "@/features/notifications/notify";
import { emitEvent } from "@/features/automation/emit";
import { addStaffMessage } from "@/features/support/server";
import { loadOrg } from "./hierarchy";
import { buildHandoff, postStaff } from "./work";
import { periodOf, refreshScores } from "./scoring";
import { sealAudit } from "./seal";
import { purgeExpiredBackups, runRetention } from "./retention";
import { settingNum, settingOn } from "./settings";

/** Scheduler handlers for staff v2 — registered in automation/jobs.ts JOB_HANDLERS. Each returns a one-line summary. */
export const STAFF_JOBS: Record<string, () => Promise<string>> = {
  /** Sends scheduled chat messages that are due, and nudges owners of follow-ups that came due. */
  "staff.scheduled": async () => {
    const due = await query<{ id: number; thread_id: number; staff_id: number; body: string }>("SELECT id, thread_id, staff_id, body FROM sky_scheduled_messages WHERE status = 'pending' AND send_at <= NOW() ORDER BY id LIMIT 50");
    let sent = 0;
    for (const m of due) {
      const t = await one<{ status: string }>("SELECT status FROM sky_chat_threads WHERE id = ?", [m.thread_id]);
      if (!t || t.status === "closed") { await exec("UPDATE sky_scheduled_messages SET status = 'failed', error = 'The chat was already closed' WHERE id = ?", [m.id]); continue; }
      try { await addStaffMessage(m.thread_id, m.staff_id, m.body); await exec("UPDATE sky_scheduled_messages SET status = 'sent', sent_at = NOW() WHERE id = ?", [m.id]); sent++; }
      catch (e) { await exec("UPDATE sky_scheduled_messages SET status = 'failed', error = ? WHERE id = ?", [(e instanceof Error ? e.message : "failed").slice(0, 190), m.id]); }
    }
    const fu = await query<{ id: number; staff_id: number; note: string }>("SELECT id, staff_id, note FROM sky_followups WHERE status = 'open' AND due_at <= NOW() AND reminded_at IS NULL LIMIT 100");
    for (const f of fu) {
      await notify({ to: { role: "admin", id: f.staff_id }, topic: "support", title: "Follow-up due", body: f.note.slice(0, 140), link: "/admin/desk" }).catch(() => undefined);
      await exec("UPDATE sky_followups SET reminded_at = NOW() WHERE id = ?", [f.id]);
    }
    return `${sent} scheduled message(s) sent, ${fu.length} follow-up reminder(s)`;
  },

  /** Chats nobody has answered inside the first-reply SLA go to the agent's superior, with context (once per chat). */
  "staff.sla_sweep": async () => {
    if (!(await settingOn("auto_escalate"))) return "auto-escalation is off";
    const mins = Math.max(1, await settingNum("sla_chat_first_min"));
    const late = await query<{ id: number; assigned_admin: number }>(
      `SELECT t.id, t.assigned_admin FROM sky_chat_threads t WHERE t.status = 'assigned' AND t.assigned_admin IS NOT NULL AND t.first_staff_reply_at IS NULL AND t.assigned_at < DATE_SUB(NOW(), INTERVAL ? MINUTE)
       AND NOT EXISTS (SELECT 1 FROM sky_escalations e WHERE e.subject_type = 'chat_thread' AND CAST(e.subject_id AS UNSIGNED) = t.id AND e.auto_raised = 1) LIMIT 30`, [mins]);
    if (!late.length) return "no chat is past its first-reply time";
    const org = await loadOrg();
    let n = 0;
    for (const t of late) {
      const boss = org.superior(t.assigned_admin);
      if (!boss) continue;
      const context = await buildHandoff(t.id);
      const reason = `Chat #${t.id} has had no reply for ${mins} minutes.`;
      const ch = await exec("INSERT INTO sky_staff_channels (kind, name, subject_type, subject_id, created_by) VALUES ('escalation', ?, 'chat_thread', ?, ?)", [`Late chat #${t.id}`, String(t.id), t.assigned_admin]);
      for (const u of [t.assigned_admin, boss]) await exec("INSERT IGNORE INTO sky_staff_channel_members (channel_id, user_id) VALUES (?,?)", [ch.insertId, u]);
      const r = await exec("INSERT INTO sky_escalations (direction, subject_type, subject_id, from_staff, to_staff, reason, context, channel_id, auto_raised) VALUES ('up','chat_thread',?,?,?,?,?,?,1)", [String(t.id), t.assigned_admin, boss, reason, context, ch.insertId]);
      await postStaff(ch.insertId, null, `${reason}\n\n${context}`, "system");
      await notify({ to: { role: "admin", id: boss }, topic: "support", title: "A chat is waiting too long", body: reason, link: "/admin/team-chat?tab=escalations", importance: "high" }).catch(() => undefined);
      await notify({ to: { role: "admin", id: t.assigned_admin }, topic: "support", title: "Please reply — your chat is waiting", body: reason, link: "/admin/support" }).catch(() => undefined);
      void emitEvent("staff.sla_breached", { escalationId: r.insertId, threadId: t.id, staffId: t.assigned_admin, to: boss }, null);
      n++;
    }
    return `${n} late chat(s) escalated`;
  },

  /** Recomputes this month's scores, then raises a warning for anyone who has dropped below the at-risk line and has none open. */
  "staff.score_refresh": async () => {
    const r = await refreshScores(periodOf());
    const risk = await settingNum("at_risk_score");
    const weak = await query<{ staff_id: number; score: number }>(
      `SELECT s.staff_id, s.score FROM sky_agent_scores s JOIN sky_staff_profiles p ON p.user_id = s.staff_id AND p.is_owner = 0 AND p.status = 'active'
       WHERE s.period = ? AND s.score IS NOT NULL AND s.score < ? AND NOT EXISTS (SELECT 1 FROM sky_staff_warnings w WHERE w.staff_id = s.staff_id AND w.status = 'open' AND w.source = 'auto')`, [periodOf(), risk]);
    for (const w of weak) {
      await exec("INSERT INTO sky_staff_warnings (staff_id, kind, reason, source) VALUES (?, 'warning', ?, 'auto')", [w.staff_id, `Score ${Math.round(w.score)} is below the ${risk} line this month.`]);
      await notify({ to: { role: "admin", id: w.staff_id }, topic: "account", title: "Your score needs attention", body: `This month's score is ${Math.round(w.score)}. See your desk for what to improve.`, link: "/admin/desk" }).catch(() => undefined);
    }
    return `${r.people} score(s) refreshed, ${weak.length} warning(s) raised`;
  },

  "audit.seal": async () => `${await sealAudit()} audit entries sealed`,

  /** Nightly clean-up of the classes that are switched on; each is backed up first. */
  "retention.run": async () => {
    const { result } = await runRetention({ mode: "live", trigger: "job", by: null });
    const gone = await purgeExpiredBackups().catch(() => 0);
    return `${Object.entries(result).filter(([, v]) => v.rows || v.error).map(([k, v]) => `${k} ${v.error ? "failed" : v.rows}`).join(", ") || "nothing due"}${gone ? `; ${gone} old backup file(s) removed` : ""}`;
  },
};
