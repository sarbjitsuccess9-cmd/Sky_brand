"use server";

import { z } from "zod";
import { saveUpload, UploadError } from "@/lib/storage";
import { CHAT_ROLES, type Attachment, type OpenResult, type PollResult, type SendResult, type ThreadRow } from "./types";
import { inboxHref, listThreads, openBusinessThread, pollThread, postMessage, reportThread, sessionParty, setBlocked, setMuted, threadFor, unreadBizCount } from "./service";

type Res = { ok: boolean; error?: string; message?: string };
const fail = (error: string): Res => ({ ok: false, error });

// ── Start / find a conversation ─────────────────────────────────────────────────────────────
const OpenIn = z.object({
  targetRole: z.enum(CHAT_ROLES as unknown as [string, ...string[]]),
  targetId: z.coerce.number().int().positive(),
  contextType: z.string().regex(/^[a-z_]{1,20}$/).optional(),
  contextRef: z.string().max(60).optional(),
  contextLabel: z.string().max(160).optional(),
});

/** Used by <MessageBusinessButton/> and anything else that needs "talk to this business". */
export async function openThreadAction(input: z.input<typeof OpenIn>): Promise<OpenResult> {
  const me = await sessionParty();
  if (!me) return { ok: false, needLogin: true, error: "Sign in to send a message." };
  const v = OpenIn.safeParse(input);
  if (!v.success) return { ok: false, error: "Couldn't open that conversation." };
  const r = await openBusinessThread({
    me,
    target: { role: v.data.targetRole as never, id: v.data.targetId },
    contextType: v.data.contextType,
    contextRef: v.data.contextRef,
    contextLabel: v.data.contextLabel,
  });
  return r.ok ? { ok: true, threadId: r.threadId, href: inboxHref(me.role, r.threadId) } : { ok: false, error: r.error };
}

// ── Send (text + up to 3 files) ─────────────────────────────────────────────────────────────
export async function sendMessageAction(fd: FormData): Promise<SendResult> {
  const me = await sessionParty();
  if (!me) return { ok: false, error: "Please sign in again." };
  const threadId = Number(fd.get("threadId"));
  const body = String(fd.get("body") ?? "");
  if (!(await threadFor(me, threadId))) return { ok: false, error: "Conversation not found." };
  const files = fd.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0).slice(0, 3);
  const attachments: Attachment[] = [];
  try {
    for (const f of files) {
      const url = await saveUpload(f, `chat/${threadId}`); // type + 10 MB checks live in saveUpload
      if (url) attachments.push({ url, name: f.name.replace(/[^\w. -]/g, "").slice(0, 80) || "file", type: f.type, size: f.size });
    }
  } catch (e) {
    return { ok: false, error: e instanceof UploadError ? e.message : "Couldn't upload that file." };
  }
  const r = await postMessage({ threadId, sender: me, body, attachments });
  return r.ok ? { ok: true, message: r.message, notice: r.notice } : { ok: false, error: r.error };
}

// ── Poll (every 4 s) ────────────────────────────────────────────────────────────────────────
export async function pollThreadAction(threadId: number, afterId: number, typing: boolean): Promise<PollResult> {
  const me = await sessionParty();
  if (!me) return { ok: false, error: "Sign in again.", messages: [], seenUpTo: 0, typing: false };
  return pollThread(me, Number(threadId), Math.max(0, Number(afterId) || 0), !!typing);
}

export async function pollInboxAction(q: string): Promise<{ threads: ThreadRow[]; unread: number }> {
  const me = await sessionParty();
  if (!me) return { threads: [], unread: 0 };
  return { threads: await listThreads(me, { q: String(q ?? "").slice(0, 80) }), unread: await unreadBizCount(me) };
}

/** For nav badges: unread messages across un-muted conversations. */
export async function unreadCountAction(): Promise<number> {
  const me = await sessionParty();
  return me ? unreadBizCount(me) : 0;
}

// ── Mute / block / report ───────────────────────────────────────────────────────────────────
export async function muteThreadAction(threadId: number, muted: boolean): Promise<Res> {
  const me = await sessionParty();
  if (!me || !(await setMuted(me, Number(threadId), !!muted))) return fail("Conversation not found.");
  return { ok: true, message: muted ? "Muted — no more badges for this chat." : "Unmuted." };
}

export async function blockThreadAction(threadId: number, blocked: boolean): Promise<Res> {
  const me = await sessionParty();
  if (!me || !(await setBlocked(me, Number(threadId), !!blocked))) return fail("Conversation not found.");
  return { ok: true, message: blocked ? "Blocked. They can no longer message you." : "Unblocked." };
}

const ReportIn = z.object({ threadId: z.coerce.number().int().positive(), messageId: z.coerce.number().int().positive().optional(), reason: z.string().trim().min(5, "Tell us briefly what's wrong.").max(300) });
export async function reportThreadAction(input: z.input<typeof ReportIn>): Promise<Res> {
  const me = await sessionParty();
  const v = ReportIn.safeParse(input);
  if (!me || !v.success) return fail(v.success ? "Sign in again." : v.error.issues[0]?.message ?? "Check the form.");
  if (!(await reportThread(me, v.data.threadId, v.data.reason, v.data.messageId))) return fail("Conversation not found.");
  return { ok: true, message: "Thanks — Sky's team will review this conversation." };
}

