"use server";

import { requirePermission } from "@/features/admin/access";
import { redirect } from "next/navigation";
import { exec, one, query } from "@/lib/db";
import { field } from "@/lib/utils";
import { audit } from "@/features/admin/audit";
import { notify } from "@/features/notifications/notify";
import { emitEvent } from "@/features/automation/emit";
import { claimThread } from "@/features/support/routing-core";
import { tx } from "@/features/support/server";
import type { ActionResult } from "@/features/admin/types";
import { actor, csvList, dtOr, fail, int, ok, staffName } from "./common";
import { buildHandoff, channelMessages, dmChannel, getThread, isMember, postStaff, type Msg } from "./work";

const TC = "/admin/team-chat";

/* ── Channels ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export async function openDmAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const to = int(fd, "user_id");
  if (!to || to === g.uid || !g.org.nodes.get(to)?.active) return fail("Choose a colleague.");
  const id = await dmChannel(g.uid, to, g.uid);
  redirect(`/admin/team-chat?c=${id}`);
}
export async function createGroupAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const name = field(fd, "name").slice(0, 120);
  const members = [...new Set(fd.getAll("members").map((x) => Number(x)).filter((x) => x && g.org.nodes.get(x)?.active))];
  if (name.length < 2 || !members.length) return fail("Name the group and pick at least one colleague.");
  const r = await exec("INSERT INTO sky_staff_channels (kind, name, created_by) VALUES ('group', ?, ?)", [name, g.uid]);
  for (const u of new Set([g.uid, ...members])) await exec("INSERT IGNORE INTO sky_staff_channel_members (channel_id, user_id) VALUES (?,?)", [r.insertId, u]);
  await postStaff(r.insertId, null, `${g.name} created "${name}".`, "system");
  await audit({ action: "teamchat.group", module: "desk", targetType: "channel", targetId: r.insertId, detail: name });
  redirect(`/admin/team-chat?c=${r.insertId}`);
}
export async function sendStaffMessage(channelId: number, body: string): Promise<{ ok: boolean; error?: string }> {
  const g = await actor("desk", "edit");
  const text = body.trim();
  if (!text) return { ok: false, error: "Write something first." };
  if (!(await isMember(channelId, g.uid))) return { ok: false, error: "You are not in this conversation." };
  await postStaff(channelId, g.uid, text);
  return { ok: true };
}
export async function pollChannelAction(channelId: number, after: number): Promise<Msg[]> {
  const g = await actor("desk", "view");
  if (!(await isMember(channelId, g.uid))) return [];
  const rows = await channelMessages(channelId, after);
  if (rows.length) await exec("UPDATE sky_staff_channel_members SET last_read_msg_id = GREATEST(last_read_msg_id, ?) WHERE channel_id = ? AND user_id = ?", [rows[rows.length - 1]!.id, channelId, g.uid]);
  return rows;
}

/* ── Case notes, follow-ups, scheduled messages (for a customer chat) ────────────────────────────────────────────────────────── */
export async function addCaseNote(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const body = field(fd, "body").slice(0, 2000);
  if (body.length < 3) return fail("Write the note.");
  const tid = int(fd, "thread_id");
  const t = tid ? await getThread(tid) : null;
  if (tid && !t) return fail("Chat not found.");
  await exec("INSERT INTO sky_case_notes (member_role, member_id, guest_token, subject_type, subject_id, body, tags, pinned, staff_id, staff_name) VALUES (?,?,?,?,?,?,?,?,?,?)", [
    t?.member_role ?? (field(fd, "member_role") || null), t?.member_id ?? (int(fd, "member_id") || null), t?.guest_token ?? null, t ? "chat_thread" : null, t ? String(t.id) : null, body, csvList(field(fd, "tags")).join(",").slice(0, 160) || null, field(fd, "pinned") === "on" ? 1 : 0, g.uid, g.name.slice(0, 120),
  ]);
  await audit({ action: "casenote.add", module: "desk", targetType: "chat_thread", targetId: tid || null, detail: body.slice(0, 80) });
  return ok("Note saved for whoever helps next.", TC);
}

export async function addFollowup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const due = dtOr(field(fd, "due_at"));
  const note = field(fd, "note").slice(0, 500);
  if (!due || note.length < 3) return fail("Say what to follow up and when.");
  const t = int(fd, "thread_id") ? await getThread(int(fd, "thread_id")) : null;
  await exec("INSERT INTO sky_followups (staff_id, member_role, member_id, subject_type, subject_id, note, due_at, created_by) VALUES (?,?,?,?,?,?,?,?)", [g.uid, t?.member_role ?? null, t?.member_id ?? null, t ? "chat_thread" : null, t ? String(t.id) : null, note, due, g.uid]);
  return ok("Reminder set.", "/admin/desk");
}
export async function completeFollowup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  await exec("UPDATE sky_followups SET status = ?, done_at = NOW() WHERE id = ? AND staff_id = ?", [field(fd, "drop") === "1" ? "dropped" : "done", int(fd, "id"), g.uid]);
  return ok("Done.", "/admin/desk");
}

export async function scheduleMessage(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const tid = int(fd, "thread_id");
  const t = await getThread(tid);
  if (!t || t.status === "closed") return fail("That chat is closed or missing.");
  if (t.assigned_admin !== g.uid) return fail("Only the person handling the chat can schedule a message into it.");
  const at = dtOr(field(fd, "send_at"));
  const body = field(fd, "body").slice(0, 2000);
  if (!at || new Date(at.replace(" ", "T")).getTime() < Date.now() - 60_000) return fail("Pick a time in the future.");
  if (body.length < 2) return fail("Write the message.");
  await exec("INSERT INTO sky_scheduled_messages (thread_id, staff_id, body, send_at) VALUES (?,?,?,?)", [tid, g.uid, body, at]);
  return ok("Scheduled. It goes out at that time from you, and is recorded in the chat.", TC);
}
export async function cancelScheduled(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  await exec("UPDATE sky_scheduled_messages SET status = 'cancelled' WHERE id = ? AND staff_id = ? AND status = 'pending'", [int(fd, "id"), g.uid]);
  return ok("Cancelled.", TC);
}

/* ── Escalation and take-over ─────────────────────────────────────────────────────────────────────────────────────────────────── */
async function reassign(subjectType: string, subjectId: string, to: number, by: number): Promise<boolean> {
  const id = Number(subjectId);
  if (subjectType === "chat_thread") return (await claimThread(tx, id, to)).ok;
  if (subjectType === "loan") { await exec("UPDATE sky_loan_applications SET assigned_staff_id = ?, assigned_agent = (SELECT TRIM(CONCAT(firstname,' ',lastname)) FROM users WHERE id = ?) WHERE id = ?", [to, to, id]); return true; }
  if (subjectType === "request") { await exec("UPDATE sky_requests SET assigned_staff = ?, assigned_at = NOW() WHERE id = ?", [to, id]); return true; }
  void by;
  return false;
}

/** Raise a chat / loan / request to your superior (or a chosen person above you), with the context attached. */
export async function raiseEscalation(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const reason = field(fd, "reason").slice(0, 600);
  if (reason.length < 8) return fail("Say what you need help with.");
  const type = ["chat_thread", "loan", "request", "other"].includes(field(fd, "subject_type")) ? field(fd, "subject_type") : "other";
  const sid = field(fd, "subject_id").replace(/\D/g, "");
  if (type !== "other" && !sid) return fail("Enter the number of the chat, loan or request.");
  let to = int(fd, "to_staff") || g.org.superior(g.uid) || 0;
  if (!to) return fail("You have no superior set — ask an Owner to place you in the org.");
  if (!g.isOwner && to !== g.org.superior(g.uid) && !g.org.isAbove(to, g.uid)) return fail("Escalate to someone above you.");
  if (type === "chat_thread") {
    const t = await getThread(Number(sid));
    if (!t) return fail("That chat doesn't exist.");
    if (t.assigned_admin !== g.uid && !g.isOwner) return fail("You can only escalate chats assigned to you.");
  }
  const context = type === "chat_thread" ? await buildHandoff(Number(sid)) : field(fd, "context").slice(0, 2000);
  const ch = await exec("INSERT INTO sky_staff_channels (kind, name, subject_type, subject_id, created_by) VALUES ('escalation', ?, ?, ?, ?)", [`Escalation: ${type === "other" ? "question" : `${type.replace("_", " ")} #${sid}`}`, type, sid || null, g.uid]);
  for (const u of [g.uid, to]) await exec("INSERT IGNORE INTO sky_staff_channel_members (channel_id, user_id) VALUES (?,?)", [ch.insertId, u]);
  const r = await exec("INSERT INTO sky_escalations (direction, subject_type, subject_id, from_staff, to_staff, reason, context, channel_id) VALUES ('up',?,?,?,?,?,?,?)", [type, sid || null, g.uid, to, reason, context, ch.insertId]);
  await postStaff(ch.insertId, g.uid, `${reason}\n\n${context}`, "handoff");
  await notify({ to: { role: "admin", id: to }, topic: "support", title: `${g.name} needs your help`, body: reason.slice(0, 140), link: `/admin/team-chat?tab=escalations`, importance: "high" }).catch(() => undefined);
  await audit({ action: "escalation.raise", module: "desk", targetType: type, targetId: sid || null, detail: reason.slice(0, 120) });
  void emitEvent("staff.escalated", { escalationId: r.insertId, subjectType: type, subjectId: sid, from: g.uid, to }, { role: "admin", id: g.uid });
  return ok("Raised. They have the context and you can talk in the escalation channel.", TC);
}

export async function respondEscalation(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const id = int(fd, "id");
  const e = await one<{ id: number; direction: string; subject_type: string | null; subject_id: string | null; from_staff: number; to_staff: number; status: string; channel_id: number | null }>("SELECT * FROM sky_escalations WHERE id = ?", [id]);
  if (!e || !["open", "accepted"].includes(e.status)) return fail("That one is already closed.");
  const mine = e.to_staff === g.uid;
  const above = g.isOwner || (g.org.isAbove(g.uid, e.from_staff) && (g.org.nodes.get(g.uid)?.canTakeOver ?? false));
  if (!mine && !above) return fail("This was sent to someone else.");
  const action = field(fd, "action");
  const text = field(fd, "response").slice(0, 800) || null;
  if (action === "accept") {
    await exec("UPDATE sky_escalations SET status = 'accepted', response = COALESCE(?, response) WHERE id = ?", [text, id]);
    if (e.channel_id) await postStaff(e.channel_id, g.uid, text ?? "I've got this.", "text");
    return ok("Accepted.", TC);
  }
  if (action === "take_over") {
    if (e.direction !== "up" || !e.subject_type || !e.subject_id) return fail("There is nothing to take over here.");
    if (!(await reassign(e.subject_type, e.subject_id, g.uid, g.uid))) return fail("Couldn't take it over — it may be closed.");
    await exec("UPDATE sky_escalations SET status = 'taken_over', response = ?, resolved_at = NOW() WHERE id = ?", [text, id]);
    if (e.channel_id) await postStaff(e.channel_id, null, `${g.name} took this over.`, "system");
    await notify({ to: { role: "admin", id: e.from_staff }, topic: "support", title: "Your escalation was taken over", body: `${g.name} is handling it now.`, link: TC }).catch(() => undefined);
    await audit({ action: "escalation.take_over", module: "desk", targetType: e.subject_type, targetId: e.subject_id, detail: `from #${e.from_staff}` });
    return ok("It's yours now.", TC);
  }
  const status = action === "decline" ? "declined" : e.direction === "ask" ? "answered" : "resolved";
  if (e.direction === "ask" && !text) return fail("Write your answer.");
  await exec("UPDATE sky_escalations SET status = ?, response = ?, resolved_at = NOW() WHERE id = ?", [status, text, id]);
  if (e.channel_id) await postStaff(e.channel_id, g.uid, text ?? status, "text");
  await notify({ to: { role: "admin", id: e.from_staff }, topic: "support", title: `${await staffName(g.uid)} ${status} your ${e.direction === "ask" ? "question" : "escalation"}`, body: (text ?? "").slice(0, 140), link: TC }).catch(() => undefined);
  await audit({ action: `escalation.${status}`, module: "desk", targetType: e.subject_type ?? "other", targetId: e.subject_id });
  return ok("Done.", TC);
}

/** A superior takes a chat straight from a lower position (no escalation needed), leaving a handoff note. */
export async function takeOverChat(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("desk", "edit");
  const t = await getThread(int(fd, "thread_id"));
  if (!t || t.status === "closed") return fail("That chat is closed or missing.");
  const from = t.assigned_admin;
  if (!g.isOwner) {
    if (!g.me?.canTakeOver) return fail("Your position can't take over chats.");
    if (!from || !g.org.isAbove(g.uid, from)) return fail("You can only take over a chat from someone below you.");
  }
  const handoff = await buildHandoff(t.id);
  const r = await claimThread(tx, t.id, g.uid);
  if (!r.ok) return fail(r.error ?? "Couldn't take it over.");
  await exec("INSERT INTO sky_case_notes (member_role, member_id, guest_token, subject_type, subject_id, body, tags, staff_id, staff_name) VALUES (?,?,?,?,?,?,?,?,?)", [t.member_role, t.member_id, t.guest_token, "chat_thread", String(t.id), `Taken over by ${g.name}${from ? ` from ${await staffName(from)}` : ""}.\n${handoff}`.slice(0, 2000), "handoff", g.uid, g.name.slice(0, 120)]);
  if (from) await notify({ to: { role: "admin", id: from }, topic: "support", title: "Your chat was taken over", body: `${g.name} is handling chat #${t.id}.`, link: TC }).catch(() => undefined);
  await audit({ action: "chat.take_over", module: "desk", targetType: "chat_thread", targetId: t.id, detail: from ? `from #${from}` : "from queue" });
  return ok("You have the chat. A handoff note was saved.", TC);
}

/** Loan agents pick an unassigned application. */
export async function claimLoan(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const g = await actor("funding", "edit");
  const id = int(fd, "id");
  const r = await exec("UPDATE sky_loan_applications SET assigned_staff_id = ?, assigned_agent = ? WHERE id = ? AND assigned_staff_id IS NULL AND is_open IS NOT NULL", [g.uid, g.name.slice(0, 120), id]);
  if (!r.affectedRows) return fail("Someone else already has this application.");
  await exec("INSERT INTO sky_loan_events (application_id, actor, actor_name, event, detail, member_visible) VALUES (?, 'staff', ?, 'assigned', ?, 1)", [id, g.name.slice(0, 120), `${g.name.split(" ")[0]} is now your loan agent`]);
  await audit({ action: "loan.claim", module: "funding", targetType: "loan", targetId: id });
  return ok("Application is yours. Open it in the lender desk to call the applicant.", "/admin/desk");
}
export async function queryEscalationsFor(_uid?: number) {
  const uid = (await requirePermission("desk", "view")).uid; // public endpoint: always the signed-in person's own, never a caller-supplied id
  return query<{ id: number; direction: string; subject_type: string | null; subject_id: string | null; from_staff: number; to_staff: number; reason: string; context: string | null; status: string; response: string | null; channel_id: number | null; created_at: string; from_name: string; to_name: string; auto_raised: number }>(
    `SELECT e.*, TRIM(CONCAT(f.firstname,' ',f.lastname)) AS from_name, TRIM(CONCAT(t.firstname,' ',t.lastname)) AS to_name FROM sky_escalations e JOIN users f ON f.id = e.from_staff JOIN users t ON t.id = e.to_staff
     WHERE e.from_staff = ? OR e.to_staff = ? ORDER BY (e.status IN ('open','accepted')) DESC, e.id DESC LIMIT 60`, [uid, uid],
  );
}
