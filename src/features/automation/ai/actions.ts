"use server";

import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { draftForRequest, suggestChatReply } from "./chat";
import { aiStatus } from "./index";

// Staff-facing AI helpers used by the support console. DRAFT ONLY — nothing is sent to a customer from here.
export type SuggestOut = { ok: boolean; text?: string; off?: boolean; reason?: string };

export async function suggestReplyAction(threadId: number): Promise<SuggestOut> {
  const s = await requirePermission("support", "edit");
  const id = Number(threadId);
  if (!id) return { ok: false, reason: "Chat not found." };
  // A draft the rules engine already wrote for the latest customer message is reused (no second AI call).
  const fresh = await one<{ id: number; draft: string }>(
    `SELECT d.id, d.draft FROM sky_ai_drafts d WHERE d.ref_type = 'chat' AND d.ref_id = ? AND d.status = 'new' AND d.created_by IS NULL
       AND d.created_at >= COALESCE((SELECT MAX(m.created_at) FROM sky_chat_messages m WHERE m.thread_id = ? AND m.sender = 'member'), d.created_at) ORDER BY d.id DESC LIMIT 1`, [id, id]);
  if (fresh) return { ok: true, text: fresh.draft };
  const r = await suggestChatReply(id, s.uid);
  return { ok: r.ok, text: r.text, off: r.off, reason: r.reason };
}

export async function suggestRequestDraftAction(requestId: number): Promise<SuggestOut> {
  const s = await requirePermission("support", "edit");
  const r = await draftForRequest(Number(requestId), s.uid);
  return { ok: r.ok, text: r.text, off: r.off, reason: r.reason };
}

export async function markDraftUsedAction(refType: "chat" | "request", refId: number): Promise<void> {
  await requirePermission("support", "edit");
  await exec("UPDATE sky_ai_drafts SET status = 'used' WHERE ref_type = ? AND ref_id = ? AND status = 'new'", [refType === "chat" ? "chat" : "request", Number(refId)]);
}

export async function aiLiteStatus(): Promise<{ on: boolean; reason: string | null }> {
  await requirePermission("support", "view");
  const s = await aiStatus();
  return { on: s.on, reason: s.reason };
}
