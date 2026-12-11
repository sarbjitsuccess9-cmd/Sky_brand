import "server-only";
import type { ProviderId } from "./types";

// Provider adapters over plain fetch (no SDK dependency). Each returns text + token usage, or throws a short Error the facade turns into a
// friendly "AI unavailable" result. Keys are read from the environment only and never logged.
export type CompleteReq = { system: string; user: string; maxTokens: number; temperature?: number; json?: boolean; model: string; signal: AbortSignal };
export type CompleteRes = { text: string; tokensIn: number; tokensOut: number };

export interface AiProvider {
  id: ProviderId;
  label: string;
  envKey: string | null;
  defaultModel: string;
  complete(req: CompleteReq, key: string): Promise<CompleteRes>;
  embed?(texts: string[], key: string, signal: AbortSignal): Promise<number[][]>;
}

const base = (env: string, dflt: string) => (process.env[env] || dflt).replace(/\/$/, "");
async function post(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}${text ? ` — ${text.replace(/\s+/g, " ").slice(0, 140)}` : ""}`);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error("Provider returned something that is not JSON");
  }
}

/** `none` — deterministic and offline: answers "disabled" so callers show the feature as off. */
export const noneProvider: AiProvider = {
  id: "none", label: "None (AI off)", envKey: null, defaultModel: "none",
  async complete() {
    throw new Error("AI is switched off");
  },
};

export const anthropicProvider: AiProvider = {
  id: "anthropic", label: "Anthropic (Claude)", envKey: "ANTHROPIC_API_KEY", defaultModel: "claude-haiku-4-5",
  async complete(r, key) {
    const j = await post(`${base("ANTHROPIC_BASE_URL", "https://api.anthropic.com")}/v1/messages`, { "x-api-key": key, "anthropic-version": "2023-06-01" },
      { model: r.model, max_tokens: r.maxTokens, ...(r.temperature != null ? { temperature: r.temperature } : {}), system: r.system, messages: [{ role: "user", content: r.user }] }, r.signal);
    const parts = (j.content as { type: string; text?: string }[] | undefined) ?? [];
    const u = (j.usage as { input_tokens?: number; output_tokens?: number } | undefined) ?? {};
    return { text: parts.filter((p) => p.type === "text").map((p) => p.text ?? "").join("").trim(), tokensIn: u.input_tokens ?? 0, tokensOut: u.output_tokens ?? 0 };
  },
};

export const openaiProvider: AiProvider = {
  id: "openai", label: "OpenAI (GPT)", envKey: "OPENAI_API_KEY", defaultModel: "gpt-4o-mini",
  async complete(r, key) {
    const j = await post(`${base("OPENAI_BASE_URL", "https://api.openai.com")}/v1/chat/completions`, { authorization: `Bearer ${key}` },
      { model: r.model, max_tokens: r.maxTokens, ...(r.temperature != null ? { temperature: r.temperature } : {}), ...(r.json ? { response_format: { type: "json_object" } } : {}), messages: [{ role: "system", content: r.system }, { role: "user", content: r.user }] }, r.signal);
    const choice = (j.choices as { message?: { content?: string } }[] | undefined)?.[0];
    const u = (j.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined) ?? {};
    return { text: (choice?.message?.content ?? "").trim(), tokensIn: u.prompt_tokens ?? 0, tokensOut: u.completion_tokens ?? 0 };
  },
  async embed(texts, key, signal) {
    const j = await post(`${base("OPENAI_BASE_URL", "https://api.openai.com")}/v1/embeddings`, { authorization: `Bearer ${key}` }, { model: "text-embedding-3-small", input: texts }, signal);
    return ((j.data as { embedding: number[] }[] | undefined) ?? []).map((d) => d.embedding);
  },
};

export const geminiProvider: AiProvider = {
  id: "gemini", label: "Google (Gemini)", envKey: "GEMINI_API_KEY", defaultModel: "gemini-2.0-flash",
  async complete(r, key) {
    const j = await post(`${base("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com")}/v1beta/models/${encodeURIComponent(r.model)}:generateContent`, { "x-goog-api-key": key },
      { systemInstruction: { parts: [{ text: r.system }] }, contents: [{ role: "user", parts: [{ text: r.user }] }], generationConfig: { maxOutputTokens: r.maxTokens, ...(r.temperature != null ? { temperature: r.temperature } : {}), ...(r.json ? { responseMimeType: "application/json" } : {}) } }, r.signal);
    const cand = (j.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined)?.[0];
    const u = (j.usageMetadata as { promptTokenCount?: number; candidatesTokenCount?: number } | undefined) ?? {};
    return { text: (cand?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim(), tokensIn: u.promptTokenCount ?? 0, tokensOut: u.candidatesTokenCount ?? 0 };
  },
  async embed(texts, key, signal) {
    const out: number[][] = [];
    for (const t of texts) {
      const j = await post(`${base("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com")}/v1beta/models/text-embedding-004:embedContent`, { "x-goog-api-key": key }, { content: { parts: [{ text: t }] } }, signal);
      out.push(((j.embedding as { values?: number[] } | undefined)?.values) ?? []);
    }
    return out;
  },
};

export const PROVIDER_MAP: Record<ProviderId, AiProvider> = { none: noneProvider, anthropic: anthropicProvider, openai: openaiProvider, gemini: geminiProvider };

/** Rough USD per 1M tokens (in / out). An ESTIMATE for the budget guard — not an invoice. */
const PRICE: [RegExp, number, number][] = [
  [/haiku/i, 1, 5], [/sonnet/i, 3, 15], [/opus/i, 15, 75],
  [/gpt-4o-mini|gpt-4\.1-mini|gpt-5-mini/i, 0.15, 0.6], [/gpt-4o|gpt-4\.1|gpt-5/i, 2.5, 10],
  [/flash/i, 0.1, 0.4], [/gemini.*pro/i, 1.25, 10],
];
export function estimateCostInr(model: string, tokensIn: number, tokensOut: number, inrPerUsd: number): number {
  const [, pin, pout] = PRICE.find(([re]) => re.test(model)) ?? [null, 3, 15];
  return ((tokensIn * pin + tokensOut * pout) / 1_000_000) * inrPerUsd;
}
