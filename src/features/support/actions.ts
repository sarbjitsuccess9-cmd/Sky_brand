"use server";

import { afterChatClosed } from "@/features/staffv2/chatHooks";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { allowShared, clientIp } from "@/lib/rateLimit";
import * as core from "./routing-core";
import {
  addMemberMessage, addStaffMessage, adminQueueCounts, createThread, customerView, ensureGuestToken, maintain, messagesAfter, openThreadFor, ownThread, tx,
  whoAmI, type ChatMessage, type Chip, type CustomerView, type Thread,
} from "./server";
import { teamForTopic } from "./teams";
import { audienceAllows, getOptionRow, getViewer, planLock, roleForTopic, type FieldDef } from "./contact";
import { createRequest, setRequestStatus } from "./requests-core";
import { clearSupportNotification } from "@/features/notifications/events";
import { requirePermission } from "@/features/admin/access";
import { emitEvent } from "@/features/automation/emit"; // AU

function parseFieldsPublic(raw: string | null): FieldDef[] {
  try {
    const a = JSON.parse(raw ?? "[]") as FieldDef[];
    return Array.isArray(a) ? a.filter((f) => f && f.key && ["text", "textarea", "select", "datetime"].includes(f.type)) : [];
  } catch {
    return [];
  }
}
const topicSchema = z.string().trim().min(1).max(80).regex(/^[a-z0-9:_\-/.]+$/i, "Bad topic");
const phoneSchema = z.string().trim().regex(/^[+\d][\d\s-]{7,18}$/, "Enter a valid phone number");

/* ── Customer widget ────────────────────────────────────────────────────────────────── */
export type ChatState = { threadId: number; status: string; messages: ChatMessage[]; needsDetails: boolean; view: CustomerView | null };
const empty = (needsDetails: boolean): ChatState => ({ threadId: 0, status: "new", messages: [], needsDetails, view: null });

async function stateFor(t: Thread, needsDetails = false): Promise<ChatState> {
  const messages = await messagesAfter(t.id, 0);
  const lastId = messages.at(-1)?.id ?? 0;
  await exec("UPDATE sky_chat_threads SET unread_member = 0, member_read_msg_id = ? WHERE id = ?", [lastId, t.id]);
  await clearSupportNotification(t.id);
  return { threadId: t.id, status: t.status, messages, needsDetails, view: await customerView(t) };
}

/** Opens the drawer: resume this visitor's open chat, or say whether we need name/phone (guests). */
export async function resumeChatAction(topic: string): Promise<ChatState> {
  const t = topicSchema.safeParse(topic);
  const who = await whoAmI();
  if (!t.success) return empty(who.kind === "guest");
  const thread = await openThreadFor(t.data, who);
  if (!thread) return empty(who.kind === "guest");
  await maintain();
  return stateFor(thread);
}

const Start = z.object({
  topic: topicSchema,
  context: z.string().trim().max(255).optional(),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  message: z.string().trim().min(1, "Type a message").max(2000),
});

export async function startChatAction(input: z.input<typeof Start>): Promise<{ ok: boolean; error?: string; state?: ChatState }> {
  const v = Start.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Check your message." };
  if (!await allowShared(`chat-start:${await clientIp()}`, 12, 60 * 60 * 1000)) return { ok: false, error: "Too many chats from this network. Please try again later or call us." };
  let who = await whoAmI();
  let guestToken: string | undefined;
  if (who.kind === "guest") {
    if (!v.data.name || v.data.name.length < 2) return { ok: false, error: "Tell us your name." };
    const ph = phoneSchema.safeParse(v.data.phone ?? "");
    if (!ph.success) return { ok: false, error: "Enter a phone number so we can call if the chat drops." };
    guestToken = await ensureGuestToken();
    who = { kind: "guest", token: guestToken };
  }
  let thread = await openThreadFor(v.data.topic, who);
  if (!thread) {
    const id = await createThread({
      topic: v.data.topic,
      context: v.data.context ?? null,
      who,
      guestToken,
      name: who.kind === "member" ? who.name || who.email : v.data.name!,
      phone: v.data.phone || null,
      email: who.kind === "member" ? who.email : null,
    });
    await addMemberMessage(id, v.data.message);
    await core.startRouting(tx, id);
    thread = await one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ?", [id]);
  } else {
    await addMemberMessage(thread.id, v.data.message);
  }
  return thread ? { ok: true, state: await stateFor(thread) } : { ok: false, error: "Couldn't start the chat." };
}

export async function sendChatAction(threadId: number, body: string): Promise<{ ok: boolean; error?: string; state?: ChatState }> {
  const text = String(body ?? "").trim().slice(0, 2000);
  if (!text) return { ok: false, error: "Type a message." };
  if (!await allowShared(`chat-msg:${await clientIp()}`, 120, 60 * 60 * 1000)) return { ok: false, error: "Slow down a little — too many messages." };
  const t = await ownThread(Number(threadId), await whoAmI());
  if (!t) return { ok: false, error: "Chat not found." };
  await addMemberMessage(t.id, text);
  const fresh = await one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ?", [t.id]);
  return { ok: true, state: await stateFor(fresh ?? t) };
}

export type PollResult = { ok: boolean; messages?: ChatMessage[]; view?: CustomerView };
/** Polled every 3 seconds by the open widget; also nudges routing (stale chats, queue). */
export async function pollChatAction(threadId: number, afterId: number): Promise<PollResult> {
  const t = await ownThread(Number(threadId), await whoAmI());
  if (!t) return { ok: false };
  await maintain();
  const messages = await messagesAfter(t.id, Math.max(0, Number(afterId) || 0));
  const lastId = messages.at(-1)?.id;
  if (lastId || t.unread_member) {
    await exec("UPDATE sky_chat_threads SET unread_member = 0, member_read_msg_id = GREATEST(member_read_msg_id, ?) WHERE id = ?", [lastId ?? 0, t.id]);
    await clearSupportNotification(t.id);
  }
  return { ok: true, messages, view: await customerView(t) };
}

/** A quick-reply chip was tapped: becomes the customer's message, updates topic + team, re-routes. */
export async function chipAction(threadId: number, index: number): Promise<{ ok: boolean; error?: string }> {
  const t = await ownThread(Number(threadId), await whoAmI());
  if (!t || t.chips_used || t.status === "closed") return { ok: false, error: "Chat not found." };
  const bot = await one<{ chips: string | null }>("SELECT chips FROM sky_chat_messages WHERE thread_id = ? AND sender = 'bot' AND chips IS NOT NULL ORDER BY id DESC LIMIT 1", [t.id]);
  let chip: Chip | undefined;
  try {
    chip = (JSON.parse(bot?.chips ?? "[]") as Chip[])[Number(index)];
  } catch {}
  if (!chip || !topicSchema.safeParse(chip.topic).success) return { ok: false, error: "Pick one of the options." };
  await exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'member', ?)", [t.id, chip.label.slice(0, 200)]);
  await exec("UPDATE sky_chat_threads SET unread_staff = unread_staff + 1, last_message_at = NOW() WHERE id = ?", [t.id]);
  await core.applyChip(tx, t.id, chip.topic, await teamForTopic(chip.topic));
  return { ok: true };
}

export async function typingAction(threadId: number): Promise<void> {
  const t = await ownThread(Number(threadId), await whoAmI());
  if (t) await exec("UPDATE sky_chat_threads SET typing_member_at = NOW() WHERE id = ?", [t.id]);
}

const Callback = z.object({
  topic: topicSchema,
  context: z.string().trim().max(255).optional(),
  name: z.string().trim().min(2, "Tell us your name").max(120),
  phone: phoneSchema,
  preferred_time: z.string().trim().max(80).optional(),
  note: z.string().trim().max(500).optional(),
});

export async function requestCallbackAction(input: z.input<typeof Callback>): Promise<{ ok: boolean; error?: string; message?: string }> {
  const v = Callback.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Check the form." };
  const ip = await clientIp();
  if (!await allowShared(`callback:${ip}`, 8, 60 * 60 * 1000)) return { ok: false, error: "We already have your requests — our team will call you shortly." };
  const viewer = await getViewer();
  const { role, sla, optionKey } = await roleForTopic(v.data.topic, "callback");
  const cb = await createRequest(tx, {
    optionKey, kind: "callback", topic: v.data.topic, roleKey: role, requesterRole: viewer.id ? viewer.role : null, requesterId: viewer.id,
    name: v.data.name, phone: v.data.phone, mode: "phone", slaMinutes: sla,
    details: { preferred_time: v.data.preferred_time || null, note: v.data.note || null, context: v.data.context ?? null },
  });
  await emitEvent("callback.requested", { requestId: cb.id, topic: v.data.topic, kind: "callback", roleKey: role, name: v.data.name.split(" ")[0], ...(viewer.id ? { userRole: viewer.role, userId: viewer.id } : {}) }, viewer.id ? { role: viewer.role, id: viewer.id } : null); // AU
  return { ok: true, message: "Done! A Sky Brand specialist will call you at the time you picked." };
}

/* ── Contact registry: request forms, meetings, video calls ───────────────────────────────── */
const toSql = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
export type SubmitResult = { ok: boolean; error?: string; message?: string };

/** Validates a registry form against the option's field definitions, then files it in sky_requests and assigns staff. */
export async function submitRequestAction(optionKey: string, values: Record<string, string>, contact: { name?: string; phone?: string }): Promise<SubmitResult> {
  const row = await getOptionRow(String(optionKey));
  const viewer = await getViewer();
  if (!row || !["request_form", "meeting", "video_call"].includes(row.kind) || !audienceAllows(row.audience, viewer.role)) return { ok: false, error: "This option isn't available." };
  const lock = planLock(row.min_plan, viewer);
  if (lock) return { ok: false, error: `${lock}. Upgrade your plan to use it.` };
  if (!await allowShared(`request:${await clientIp()}:${viewer.id ?? "g"}`, 10, 60 * 60 * 1000)) return { ok: false, error: "You've sent a few requests already — we'll be in touch shortly." };

  const phone = phoneSchema.safeParse(contact.phone ?? "");
  if (!phone.success) return { ok: false, error: "Enter a phone number we can reach you on." };
  const name = (viewer.id ? viewer.name : contact.name)?.trim().slice(0, 120);
  if (!name || name.length < 2) return { ok: false, error: "Tell us your name." };

  const clean: Record<string, string> = {};
  for (const f of parseFieldsPublic(row.fields)) {
    const raw = String(values[f.key] ?? "").trim();
    if (!raw) {
      if (f.required) return { ok: false, error: `Please fill in “${f.label}”.` };
      continue;
    }
    if (f.type === "select" && !(f.options ?? []).includes(raw)) return { ok: false, error: `Choose one of the options for “${f.label}”.` };
    if (f.type === "datetime" && Number.isNaN(new Date(raw).getTime())) return { ok: false, error: `“${f.label}” isn't a valid date and time.` };
    clean[f.key] = raw.slice(0, f.type === "textarea" ? 2000 : 300);
  }
  let preferred: string | null = null;
  if (clean.preferred_at) {
    const d = new Date(clean.preferred_at);
    if (d.getTime() < Date.now() - 60_000 || d.getTime() > Date.now() + 90 * 864e5) return { ok: false, error: "Pick a date within the next 90 days." };
    preferred = toSql(d);
  }
  const mode = clean.mode === "in_person" ? "in_person" : row.kind === "request_form" ? "online" : (clean.mode as "online" | undefined) ?? "online";
  if (mode === "in_person" && !clean.city) return { ok: false, error: "Tell us your city for an in-person meeting." };
  const res = await createRequest(tx, {
    optionKey: row.option_key, kind: row.kind, topic: row.topic, roleKey: row.roles.split(",")[0]!.trim(), requesterRole: viewer.id ? viewer.role : null, requesterId: viewer.id,
    name, phone: phone.data, email: viewer.email || null, mode, city: clean.city ?? null, preferredAt: preferred, details: clean, slaMinutes: row.sla_minutes,
  });
  await emitEvent("request.created", { requestId: res.id, topic: row.topic, kind: row.kind, roleKey: row.roles.split(",")[0]!.trim(), name: name.split(" ")[0], ...(viewer.id ? { userRole: viewer.role, userId: viewer.id } : {}) }, viewer.id ? { role: viewer.role, id: viewer.id } : null); // AU
  revalidatePath("/engine/help");
  revalidatePath("/seller/help");
  return {
    ok: true,
    message: res.result === "assigned" ? `Request received — ${row.label} is with our team and you'll hear from us soon.` : "Request received — we're finding the right specialist and will contact you.",
  };
}

export async function cancelMyRequestAction(requestId: number): Promise<{ ok: boolean }> {
  const v = await getViewer();
  if (!v.id) return { ok: false };
  const mine = await one<{ id: number }>("SELECT id FROM sky_requests WHERE id = ? AND requester_role = ? AND requester_id = ? AND status IN ('requested','assigned')", [Number(requestId), v.role, v.id]);
  if (!mine) return { ok: false };
  const ok = await setRequestStatus(tx, mine.id, "cancelled", null, "Cancelled by the member");
  revalidatePath("/engine/help");
  revalidatePath("/seller/help");
  return { ok };
}

/* ── Staff console ──────────────────────────────────────────────────────────────────── */
export type StaffResult = { ok: boolean; message: string; ts: number } | undefined;
const res = (ok: boolean, message: string): StaffResult => ({ ok, message, ts: Date.now() });
const staff = async () => requirePermission("support", "edit");

/** Called every ~20 s by the admin layout while a tab is open: keeps the staff member "live" and nudges routing. */
export async function heartbeatAction(): Promise<{ ok: boolean; mine: number; queue: number; unread: number }> {
  const s = await getSession();
  if (!s || s.role !== "admin") return { ok: false, mine: 0, queue: 0, unread: 0 };
  await core.heartbeat({ query: (sql, p) => one(sql, p) as never, exec: (sql, p) => exec(sql, p) }, s.uid);
  await maintain(true);
  return { ok: true, ...(await adminQueueCounts(s.uid)) };
}

export async function setPresenceAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const status = String(fd.get("status"));
  if (!["online", "away", "offline"].includes(status)) return res(false, "Pick a status.");
  await core.setPresence({ query: (sql, p) => one(sql, p) as never, exec: (sql, p) => exec(sql, p) }, s.uid, status as "online" | "away" | "offline");
  await maintain(true); // going offline hands chats over; going online picks up the queue
  revalidatePath("/admin/support");
  return res(true, status === "online" ? "You're live — chats will come to you." : status === "away" ? "You're away — no new chats, current ones stay with you." : "You're offline — your chats were handed to colleagues.");
}

const Settings = z.object({ max: z.coerce.number().int().min(1).max(8), teams: z.string().trim().max(255) });
export async function savePresenceSettingsAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const v = Settings.safeParse({ max: fd.get("max_chats"), teams: fd.getAll("teams").map(String).join(",") });
  if (!v.success) return res(false, "Chats at a time must be 1–8.");
  await exec("INSERT INTO staff_presence (staff_id, status, max_chats, teams) VALUES (?, 'offline', ?, ?) ON DUPLICATE KEY UPDATE max_chats = VALUES(max_chats), teams = VALUES(teams)", [s.uid, v.data.max, v.data.teams.replace(/[^a-z0-9_,-]/gi, "")]);
  revalidatePath("/admin/support");
  return res(true, "Saved.");
}

export async function staffClaimAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const r = await core.claimThread(tx, Number(fd.get("thread_id")), s.uid);
  revalidatePath("/admin/support");
  return r.ok ? res(true, "It's yours.") : res(false, r.error ?? "Couldn't pick this chat.");
}

export async function staffReplyAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const id = Number(fd.get("thread_id"));
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  if (!id || !body) return res(false, "Write a reply first.");
  const t = await one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ?", [id]);
  if (!t || t.status === "closed") return res(false, "This chat is closed.");
  if (t.assigned_admin !== s.uid || t.status !== "assigned") {
    if (t.assigned_admin && t.status === "assigned") return res(false, "Someone else has this chat — press Pick to take it over.");
    const c = await core.claimThread(tx, id, s.uid); // replying to a waiting chat = picking it
    if (!c.ok) return res(false, c.error ?? "Couldn't pick this chat.");
  }
  await addStaffMessage(id, s.uid, body);
  await exec("UPDATE sky_chat_threads SET unread_staff = 0, staff_read_msg_id = (SELECT COALESCE(MAX(id), 0) FROM sky_chat_messages WHERE thread_id = ?) WHERE id = ?", [id, id]);
  revalidatePath("/admin/support");
  return res(true, "Sent.");
}

export async function staffTypingAction(threadId: number): Promise<void> {
  const s = await getSession();
  if (s?.role === "admin") await exec("UPDATE sky_chat_threads SET typing_staff_at = NOW() WHERE id = ? AND assigned_admin = ?", [Number(threadId), s.uid]);
}

export async function staffTransferAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const id = Number(fd.get("thread_id"));
  const to = String(fd.get("to") ?? "");
  const r = to.startsWith("staff:") ? await core.transferThread(tx, id, s.uid, { staffId: Number(to.slice(6)) }) : to.startsWith("team:") ? await core.transferThread(tx, id, s.uid, { team: to.slice(5).replace(/[^a-z0-9_-]/gi, "") }) : { ok: false, error: "Choose where to send it." };
  revalidatePath("/admin/support");
  return r.ok ? res(true, "Transferred.") : res(false, r.error ?? "Couldn't transfer.");
}

const TAGS = ["resolved", "billing", "technical", "sales", "no-response", "spam"];
export async function staffCloseAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const tag = String(fd.get("tag") ?? "");
  const done = await core.closeThread(tx, Number(fd.get("thread_id")), s.uid, String(fd.get("note") ?? "").trim() || null, TAGS.includes(tag) ? tag : null);
  revalidatePath("/admin/support");
  if (done) void afterChatClosed(Number(fd.get("thread_id"))); // STF: ask the customer to rate the agent
  return done ? res(true, "Chat closed.") : res(false, "Already closed.");
}

export async function staffMarkReadAction(threadId: number): Promise<void> {
  const s = await getSession();
  if (s?.role !== "admin") return;
  await exec("UPDATE sky_chat_threads SET unread_staff = 0, staff_read_msg_id = (SELECT COALESCE(MAX(id), 0) FROM sky_chat_messages WHERE thread_id = ?) WHERE id = ?", [Number(threadId), Number(threadId)]);
}

export async function staffCallbackAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await staff();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["new", "called", "closed"].includes(status)) return res(false, "Pick a status.");
  await exec("UPDATE sky_callback_requests SET status = ?, staff_note = ?, assigned_admin = COALESCE(assigned_admin, ?) WHERE id = ?", [status, String(fd.get("staff_note") ?? "").trim().slice(0, 500) || null, s.uid, id]);
  revalidatePath("/admin/support");
  return res(true, "Callback updated.");
}

const BotMsg = z.object({
  msg_key: z.string().regex(/^[a-z_]{2,30}$/),
  body: z.string().trim().min(1).max(600),
  chips: z.string().trim().max(2000).optional().default(""),
});
export async function saveBotMessageAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  await staff();
  const v = BotMsg.safeParse({ msg_key: fd.get("msg_key"), body: fd.get("body"), chips: fd.get("chips") ?? "" });
  if (!v.success) return res(false, "Write the message text.");
  let chips: string | null = null;
  if (v.data.chips) {
    try {
      const arr = JSON.parse(v.data.chips) as { label: string; topic: string }[];
      if (!Array.isArray(arr) || arr.some((c) => !c.label || !topicSchema.safeParse(c.topic).success)) throw new Error();
      chips = JSON.stringify(arr.slice(0, 8).map((c) => ({ label: String(c.label).slice(0, 40), topic: c.topic })));
    } catch {
      return res(false, 'Chips must look like [{"label":"Plans","topic":"billing"}].');
    }
  }
  await exec("UPDATE sky_chat_bot_messages SET body = ?, chips = ?, is_active = ? WHERE msg_key = ?", [v.data.body, chips, fd.get("is_active") ? 1 : 0, v.data.msg_key]);
  revalidatePath("/admin/support");
  return res(true, "Bot message saved.");
}
