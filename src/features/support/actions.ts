"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { exec } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { allow, clientIp } from "@/lib/rateLimit";
import { addMessage, createThread, ensureGuestToken, messagesAfter, openThreadFor, ownThread, whoAmI, type ChatMessage } from "./server";
import { teamForTopic } from "./teams";

const topicSchema = z.string().trim().min(1).max(80).regex(/^[a-z0-9:_\-/.]+$/i, "Bad topic");
const phoneSchema = z.string().trim().regex(/^[+\d][\d\s-]{7,18}$/, "Enter a valid phone number");

export type ChatState = { threadId: number; status: string; messages: ChatMessage[]; needsDetails: boolean };

/** Opens the drawer: resume an open chat on this topic, or tell the UI whether we need name/phone (guests). */
export async function resumeChatAction(topic: string): Promise<ChatState> {
  const t = topicSchema.safeParse(topic);
  const who = await whoAmI();
  if (!t.success) return { threadId: 0, status: "new", messages: [], needsDetails: who.kind === "guest" };
  const thread = await openThreadFor(t.data, who);
  if (!thread) return { threadId: 0, status: "new", messages: [], needsDetails: who.kind === "guest" };
  await exec("UPDATE sky_chat_threads SET unread_member = 0 WHERE id = ?", [thread.id]);
  return { threadId: thread.id, status: thread.status, messages: await messagesAfter(thread.id, 0), needsDetails: false };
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
  if (!allow(`chat-start:${await clientIp()}`, 12, 60 * 60 * 1000)) return { ok: false, error: "Too many chats from this network. Please try again later or call us." };
  let who = await whoAmI();
  let guestToken: string | undefined;
  if (who.kind === "guest") {
    if (!v.data.name || v.data.name.length < 2) return { ok: false, error: "Tell us your name." };
    const ph = phoneSchema.safeParse(v.data.phone ?? "");
    if (!ph.success) return { ok: false, error: "Enter a phone number so we can call if the chat drops." };
    guestToken = await ensureGuestToken();
    who = { kind: "guest", token: guestToken };
  }
  const existing = await openThreadFor(v.data.topic, who);
  const threadId =
    existing?.id ??
    (await createThread({
      topic: v.data.topic,
      context: v.data.context ?? null,
      who,
      guestToken,
      name: who.kind === "member" ? who.name || who.email : v.data.name!,
      phone: v.data.phone || null,
      email: who.kind === "member" ? who.email : null,
    }));
  await addMessage(threadId, "member", v.data.message);
  return { ok: true, state: { threadId, status: existing?.status ?? "open", messages: await messagesAfter(threadId, 0), needsDetails: false } };
}

export async function sendChatAction(threadId: number, body: string): Promise<{ ok: boolean; error?: string; messages?: ChatMessage[] }> {
  const text = String(body ?? "").trim().slice(0, 2000);
  if (!text) return { ok: false, error: "Type a message." };
  if (!allow(`chat-msg:${await clientIp()}`, 120, 60 * 60 * 1000)) return { ok: false, error: "Slow down a little — too many messages." };
  const t = await ownThread(Number(threadId), await whoAmI());
  if (!t) return { ok: false, error: "Chat not found." };
  await addMessage(t.id, "member", text);
  return { ok: true, messages: await messagesAfter(t.id, 0) };
}

/** Polled every 3 seconds by the open drawer. */
export async function pollChatAction(threadId: number, afterId: number): Promise<{ ok: boolean; status?: string; messages?: ChatMessage[] }> {
  const t = await ownThread(Number(threadId), await whoAmI());
  if (!t) return { ok: false };
  const messages = await messagesAfter(t.id, Math.max(0, Number(afterId) || 0));
  if (t.unread_member) await exec("UPDATE sky_chat_threads SET unread_member = 0 WHERE id = ?", [t.id]);
  return { ok: true, status: t.status, messages };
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
  if (!allow(`callback:${ip}`, 8, 60 * 60 * 1000)) return { ok: false, error: "We already have your requests — our team will call you shortly." };
  const who = await whoAmI();
  await exec(
    `INSERT INTO sky_callback_requests (topic, team, context, member_role, member_id, name, phone, preferred_time, note, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      v.data.topic,
      await teamForTopic(v.data.topic),
      v.data.context ?? null,
      who.kind === "member" ? who.role : null,
      who.kind === "member" ? who.id : null,
      v.data.name,
      v.data.phone,
      v.data.preferred_time || null,
      v.data.note || null,
      ip,
    ],
  );
  return { ok: true, message: "Done! A Sky Brand specialist will call you at the time you picked." };
}

/* ── Staff ─────────────────────────────────────────────────────────────────────────── */
export type StaffResult = { ok: boolean; message: string; ts: number } | undefined;
const res = (ok: boolean, message: string): StaffResult => ({ ok, message, ts: Date.now() });

export async function staffReplyAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await requireRole("admin");
  const id = Number(fd.get("thread_id"));
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  if (!id || !body) return res(false, "Write a reply first.");
  await addMessage(id, "staff", body, s.uid);
  await exec("UPDATE sky_chat_threads SET status = 'assigned', assigned_admin = COALESCE(assigned_admin, ?), unread_staff = 0 WHERE id = ?", [s.uid, id]);
  revalidatePath("/admin/support");
  return res(true, "Reply sent.");
}

export async function staffThreadAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await requireRole("admin");
  const id = Number(fd.get("thread_id"));
  const op = String(fd.get("op"));
  if (op === "claim") await exec("UPDATE sky_chat_threads SET assigned_admin = ?, status = 'assigned' WHERE id = ?", [s.uid, id]);
  else if (op === "close") {
    await exec("UPDATE sky_chat_threads SET status = 'closed', closed_at = NOW(), unread_staff = 0 WHERE id = ?", [id]);
    await exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'system', 'This chat was closed. Write again any time — we reopen it instantly.')", [id]);
  } else if (op === "reopen") await exec("UPDATE sky_chat_threads SET status = 'open', closed_at = NULL WHERE id = ?", [id]);
  else if (op === "read") await exec("UPDATE sky_chat_threads SET unread_staff = 0 WHERE id = ?", [id]);
  else if (op === "team") {
    const team = String(fd.get("team") ?? "").slice(0, 40);
    if (team) await exec("UPDATE sky_chat_threads SET team = ? WHERE id = ?", [team, id]);
  } else return res(false, "Unknown action.");
  revalidatePath("/admin/support");
  return res(true, "Updated.");
}

export async function staffCallbackAction(_p: StaffResult, fd: FormData): Promise<StaffResult> {
  const s = await requireRole("admin");
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["new", "called", "closed"].includes(status)) return res(false, "Pick a status.");
  await exec("UPDATE sky_callback_requests SET status = ?, staff_note = ?, assigned_admin = COALESCE(assigned_admin, ?) WHERE id = ?", [
    status,
    String(fd.get("staff_note") ?? "").trim().slice(0, 500) || null,
    s.uid,
    id,
  ]);
  revalidatePath("/admin/support");
  return res(true, "Callback updated.");
}
