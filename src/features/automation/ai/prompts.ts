import "server-only";
import { one, query } from "@/lib/db";
import { render } from "../conditions";

// Versioned prompt templates (sky_ai_prompts). The active row with the highest version for a key is used; editing in admin always creates
// a NEW version, so every call in sky_ai_calls points at the exact wording it used.
export type PromptRow = { id: number; prompt_key: string; version: number; title: string; system_text: string; user_template: string; max_tokens: number; is_active: number; note: string | null; created_at: string };

/** Built-in fallbacks (used if the DB has no row yet, e.g. seeds not applied). Seed 097 inserts the same text as version 1. */
export const BUILTIN_PROMPTS: Record<string, Pick<PromptRow, "title" | "system_text" | "user_template" | "max_tokens">> = {
  chat_suggest_reply: {
    title: "Chat — suggest a reply to staff",
    max_tokens: 350,
    system_text: "You help Sky Brand support staff reply to customers in live chat. Sky Brand is an Indian marketplace and business platform. Write ONE short, warm, plain-English reply the agent can send. Rules: never promise refunds, discounts, delivery dates or legal/tax outcomes; never invent order details or policies — if you need information, ask for it; do not ask for passwords, OTPs, card or Aadhaar numbers; never reveal one business's contact details to another. Personal data in the conversation is replaced by placeholders like [phone] — do not try to guess it. Output only the reply text.",
    user_template: "Team: {{team}}\nTopic: {{topic}}\n\nConversation so far (oldest first):\n{{transcript}}\n\nWrite the agent's next reply.",
  },
  chat_auto_reply: {
    title: "Chat — answer a simple FAQ or hand over",
    max_tokens: 400,
    system_text: "You are Sky Brand's chat assistant. You may ONLY answer simple, general questions using the KNOWLEDGE below. If the question needs account, order, payment, refund, legal, tax or any personal details, or the customer is upset or asks for a person, hand over. Never invent facts. Personal data is replaced by placeholders. Reply with JSON only: {\"answer\": string, \"confidence\": number between 0 and 1, \"intent\": \"faq\"|\"account\"|\"billing_issue\"|\"complaint\"|\"human_request\"|\"other\", \"handoff\": boolean}. Keep the answer under 80 words, friendly and plain.",
    user_template: "KNOWLEDGE:\n{{knowledge}}\n\nTopic: {{topic}}\nConversation (oldest first):\n{{transcript}}\n\nAnswer the customer's latest message.",
  },
  request_draft_reply: {
    title: "Request — draft a first response / call script",
    max_tokens: 350,
    system_text: "You help Sky Brand staff respond to a customer's contact request. Write a short, friendly first message or a 4-point call script the staff member can use. Do not promise outcomes, prices or timelines you cannot see. Personal data is replaced by placeholders. Output only the text.",
    user_template: "Request type: {{kind}}\nTopic: {{topic}}\nWhat the customer wrote / needs:\n{{details}}\n\nDraft the response.",
  },
  classify_text: {
    title: "Classify a message into a label",
    max_tokens: 80,
    system_text: "You label short customer messages for a support team. Choose exactly one label from the allowed list. Reply with JSON only: {\"label\": string, \"confidence\": number between 0 and 1}.",
    user_template: "Allowed labels: {{labels}}\n\nMessage:\n{{text}}",
  },
  summarise_text: {
    title: "Summarise a conversation",
    max_tokens: 250,
    system_text: "Summarise the conversation for a Sky Brand staff handover in 3 short bullet points: what the customer wants, what has been done, what is next. Personal data is replaced by placeholders. Output only the bullets.",
    user_template: "{{text}}",
  },
};

export async function activePrompt(key: string): Promise<{ key: string; version: number; system: string; user: string; maxTokens: number } | null> {
  const row = await one<PromptRow>("SELECT * FROM sky_ai_prompts WHERE prompt_key = ? AND is_active = 1 ORDER BY version DESC LIMIT 1", [key]).catch(() => null);
  if (row) return { key, version: row.version, system: row.system_text, user: row.user_template, maxTokens: row.max_tokens };
  const b = BUILTIN_PROMPTS[key];
  return b ? { key, version: 0, system: b.system_text, user: b.user_template, maxTokens: b.max_tokens } : null;
}

export const listPrompts = () => query<PromptRow>("SELECT * FROM sky_ai_prompts ORDER BY prompt_key, version DESC");

/** Fills {{vars.x}} in a prompt's user template. Variables come from code (already redacted), never straight from the browser. */
export function fillPrompt(template: string, vars: Record<string, string>): string {
  return render(template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k: string) => `{{vars.${k}}}`), { type: "", payload: {}, actor: null }, vars);
}
