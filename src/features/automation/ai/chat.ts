import "server-only";
import { exec, one, query } from "@/lib/db";
import { aiComplete, aiStatus, parseJsonLoose } from "./index";
import { aiSettings, num } from "./settings";
import { redactPII } from "./redact";

/**
 * AI ASSISTANT MODE for support (minimal hook points in src/features/support):
 *  - suggestChatReply(): staff presses "Suggest reply" in the live console → a DRAFT is returned for the composer. A person edits + sends.
 *  - autoReplyToChat(): optional, behind flag `ai_auto_reply` (+ `ai_assistant`). Answers simple FAQ-class questions while the customer waits
 *    for a person, from a small KNOWLEDGE block; hands over (and says so) on low confidence, a request for a person, an upset customer,
 *    account/billing/legal topics, or after N automatic answers. It never answers once a human has replied in that chat.
 *  - draftForRequest(): a first response / call script for a contact request.
 * AI off (no key / switch / budget) is a normal state: every function returns { off: true, reason } and changes nothing.
 */
export type SuggestResult = { ok: boolean; text?: string; off?: boolean; reason?: string; draftId?: number };

type Msg = { id: number; sender: string; body: string };

async function transcript(threadId: number, limit = 14): Promise<{ text: string; msgs: Msg[] }> {
  const rows = await query<Msg>("SELECT id, sender, body FROM sky_chat_messages WHERE thread_id = ? AND (sender IN ('member','staff') OR (sender = 'bot' AND body LIKE '%(Automated answer%')) ORDER BY id DESC LIMIT ?", [threadId, limit]); // routing bot lines (queue position, greeting) are not part of the conversation
  const msgs = rows.reverse();
  const label = (s: string) => (s === "member" ? "Customer" : s === "staff" ? "Agent" : "Assistant");
  return { text: msgs.map((m) => `${label(m.sender)}: ${m.body.replace(/\s+/g, " ").slice(0, 600)}`).join("\n"), msgs };
}

async function knowledge(): Promise<string> {
  const [canned, guides] = await Promise.all([
    query<{ title: string; body: string }>("SELECT title, body FROM sky_chat_canned WHERE is_active = 1 ORDER BY sort_order LIMIT 20").catch(() => []),
    query<{ title: string; summary: string | null }>("SELECT title, summary FROM sky_posts WHERE status = 'published' AND type IN ('faq','guide') ORDER BY views DESC LIMIT 15").catch(() => []),
  ]);
  const lines = [
    "- Sky Brand is an Indian marketplace (shop) plus a Business Engine for entrepreneurs (plans from Spark to Empire).",
    "- Live chat staff are online roughly 9am to 9pm India time; outside that, leave a message or request a call-back at /support#call.",
    ...canned.map((c) => `- ${c.title}: ${c.body.replace(/\s+/g, " ").slice(0, 240)}`),
    ...guides.map((g) => `- Help article “${g.title}”${g.summary ? `: ${g.summary.replace(/\s+/g, " ").slice(0, 200)}` : ""}`),
  ];
  return lines.join("\n");
}

async function threadMeta(threadId: number) {
  return one<{ id: number; topic: string; team: string; status: string; first_staff_reply_at: string | null; assigned_admin: number | null }>(
    "SELECT id, topic, team, status, first_staff_reply_at, assigned_admin FROM sky_chat_threads WHERE id = ?", [threadId]);
}

async function saveDraft(refType: "chat" | "request", refId: number, text: string, staffId: number | null, intent?: string, confidence?: number): Promise<number> {
  const r = await exec("INSERT INTO sky_ai_drafts (ref_type, ref_id, draft, intent, confidence, created_by) VALUES (?,?,?,?,?,?)", [refType, refId, text.slice(0, 4000), intent ?? null, confidence ?? null, staffId]);
  return r.insertId;
}

export async function suggestChatReply(threadId: number, staffId: number | null): Promise<SuggestResult> {
  const st = await aiStatus();
  if (!st.on) return { ok: false, off: true, reason: st.reason ?? "AI is off" };
  const t = await threadMeta(threadId);
  if (!t) return { ok: false, reason: "Chat not found." };
  const tr = await transcript(threadId);
  if (!tr.msgs.length) return { ok: false, reason: "There is nothing to reply to yet." };
  const r = await aiComplete({ purpose: "chat_suggest", promptKey: "chat_suggest_reply", vars: { team: t.team, topic: t.topic, transcript: tr.text }, refType: "chat", refId: threadId, staffId });
  if (!r.ok || !r.text) return { ok: false, off: r.disabled, reason: r.reason ?? "No suggestion this time." };
  const text = r.text.replace(/^["“]|["”]$/g, "").trim();
  return { ok: true, text, draftId: await saveDraft("chat", threadId, text, staffId) };
}

type AutoOut = { answer?: string; confidence?: number; intent?: string; handoff?: boolean };
export type AutoResult = { done: boolean; action: "off" | "skipped" | "answered" | "handoff"; detail: string };

const HUMAN_WORDS = /\b(agent|human|real person|a person|representative|talk to someone|call me|supervisor|manager)\b/i;
const UPSET_WORDS = /\b(refund|cheated|fraud|scam|complaint|legal|lawyer|court|police|worst|angry|useless|not working)\b/i;

export async function autoReplyToChat(threadId: number, opts: { minConfidence?: number; dryRun?: boolean } = {}): Promise<AutoResult> {
  const st = await aiStatus();
  if (!st.autoReplyFlag) return { done: false, action: "off", detail: "AI auto-reply switch is off" };
  if (!st.on) return { done: false, action: "off", detail: st.reason ?? "AI is off" };
  const s = await aiSettings();
  const minConf = opts.minConfidence ?? num(s.auto_reply_min_confidence, 0.8);
  const maxReplies = num(s.auto_reply_max_per_chat, 3);

  const t = await threadMeta(threadId);
  if (!t || t.status === "closed") return { done: false, action: "skipped", detail: "chat closed or missing" };
  const humanReplied = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_chat_messages WHERE thread_id = ? AND sender = 'staff'", [threadId]);
  if (t.first_staff_reply_at || Number(humanReplied?.n)) return { done: false, action: "skipped", detail: "a person has already replied" };
  const state = await one<{ auto_replies: number; handed_off: number; last_msg_id: number }>("SELECT auto_replies, handed_off, last_msg_id FROM sky_chat_ai_state WHERE thread_id = ?", [threadId]);
  if (state?.handed_off) return { done: false, action: "skipped", detail: "already handed to a person" };
  const tr = await transcript(threadId);
  const last = tr.msgs.at(-1);
  if (!last || last.sender !== "member") return { done: false, action: "skipped", detail: "last message is not from the customer" };
  if (state && last.id <= state.last_msg_id) return { done: false, action: "skipped", detail: "already handled this message" };

  const handoff = async (why: string, intent?: string, conf?: number): Promise<AutoResult> => {
    if (!opts.dryRun) {
      await exec("INSERT INTO sky_chat_ai_state (thread_id, handed_off, last_msg_id, last_intent, last_confidence) VALUES (?,1,?,?,?) ON DUPLICATE KEY UPDATE handed_off = 1, last_msg_id = VALUES(last_msg_id), last_intent = VALUES(last_intent), last_confidence = VALUES(last_confidence)", [threadId, last.id, intent ?? null, conf ?? null]);
      await exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'system', ?)", [threadId, "A Sky Brand team member will pick this up and reply here shortly."]);
      await exec("UPDATE sky_chat_threads SET last_message_at = NOW(), unread_member = unread_member + 1 WHERE id = ?", [threadId]);
    }
    return { done: true, action: "handoff", detail: why };
  };

  if (HUMAN_WORDS.test(last.body) || UPSET_WORDS.test(last.body)) return handoff("customer asked for a person or sounds upset");
  if ((state?.auto_replies ?? 0) >= maxReplies) return handoff(`already answered ${maxReplies} times`);

  const r = await aiComplete({ purpose: "chat_auto_reply", promptKey: "chat_auto_reply", vars: { knowledge: await knowledge(), topic: t.topic, transcript: tr.text }, json: true, refType: "chat", refId: threadId });
  if (!r.ok) return { done: false, action: "off", detail: r.reason ?? "AI could not answer" };
  const j = parseJsonLoose<AutoOut>(r.text);
  const answer = String(j?.answer ?? "").trim();
  const conf = Number(j?.confidence ?? 0);
  if (!j || !answer || j.handoff || conf < minConf || !["faq", "other"].includes(String(j.intent ?? "faq"))) return handoff(`low confidence (${conf.toFixed(2)}) or not a plain FAQ (${j?.intent ?? "unknown"})`, j?.intent, conf);
  if (opts.dryRun) return { done: true, action: "answered", detail: `would answer (${conf.toFixed(2)}): ${answer.slice(0, 80)}` };
  const clean = redactPII(answer).text.slice(0, 900); // never echo personal data back out of a model
  await exec("INSERT INTO sky_chat_messages (thread_id, sender, body) VALUES (?, 'bot', ?)", [threadId, `${clean}\n\n(Automated answer — type “agent” and a person will take over.)`]);
  await exec("UPDATE sky_chat_threads SET last_message_at = NOW(), unread_member = unread_member + 1 WHERE id = ?", [threadId]);
  await exec("INSERT INTO sky_chat_ai_state (thread_id, auto_replies, last_msg_id, last_intent, last_confidence) VALUES (?,1,?,?,?) ON DUPLICATE KEY UPDATE auto_replies = auto_replies + 1, last_msg_id = VALUES(last_msg_id), last_intent = VALUES(last_intent), last_confidence = VALUES(last_confidence)", [threadId, last.id, j.intent ?? "faq", conf]);
  return { done: true, action: "answered", detail: `answered (${conf.toFixed(2)})` };
}

export async function draftForRequest(requestId: number, staffId: number | null): Promise<SuggestResult> {
  const st = await aiStatus();
  if (!st.on) return { ok: false, off: true, reason: st.reason ?? "AI is off" };
  const r0 = await one<{ kind: string; topic: string; details: string | null; name: string }>("SELECT kind, topic, details, name FROM sky_requests WHERE id = ?", [requestId]);
  if (!r0) return { ok: false, reason: "Request not found." };
  let details = "";
  try {
    details = Object.entries(JSON.parse(r0.details ?? "{}") as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`).join("\n");
  } catch {
    details = r0.details ?? "";
  }
  const r = await aiComplete({ purpose: "request_draft", promptKey: "request_draft_reply", vars: { kind: r0.kind, topic: r0.topic, details: `${r0.name ? `Customer first name: ${r0.name.split(" ")[0]}\n` : ""}${details || "(no details given)"}` }, refType: "request", refId: requestId, staffId });
  if (!r.ok || !r.text) return { ok: false, off: r.disabled, reason: r.reason ?? "No suggestion this time." };
  return { ok: true, text: r.text, draftId: await saveDraft("request", requestId, r.text, staffId) };
}
