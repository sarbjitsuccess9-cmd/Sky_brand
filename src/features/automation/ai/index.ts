import "server-only";
import { exec, one } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { activePrompt, fillPrompt } from "./prompts";
import { PROVIDER_MAP, estimateCostInr } from "./providers";
import { redactPII } from "./redact";
import { aiSettings, num, providerKey, providerKeyName } from "./settings";
import type { AiResult, AiStatus, ProviderId } from "./types";

/**
 * AI ADAPTER FACADE — everything in the platform that wants a model goes through here.
 *   const r = await aiComplete({ purpose: "chat_suggest", promptKey: "chat_suggest_reply", vars: { transcript, team, topic } });
 *   if (r.disabled) …show "AI is off"…   // never an error: no key / switch off / budget used / provider down all come back as ok:false
 * Guardrails applied to every call: kill switch (flag `ai_assistant`), provider + key present, per-day budget and call cap, max tokens,
 * PII redaction of everything sent, a 20 s timeout, and a row in sky_ai_calls (purpose, tokens, cost estimate, latency, ok).
 */
export type { AiResult, AiStatus, ProviderId } from "./types";

export async function aiStatus(): Promise<AiStatus> {
  const [s, flagOn, autoReplyFlag] = await Promise.all([aiSettings(), flag("ai_assistant"), flag("ai_auto_reply")]);
  const provider = (["anthropic", "openai", "gemini"].includes(s.provider) ? s.provider : "none") as ProviderId;
  const configured = provider !== "none" && Boolean(providerKey(provider));
  const today = await one<{ spent: number | null; calls: number }>("SELECT SUM(cost_inr) AS spent, COUNT(*) AS calls FROM sky_ai_calls WHERE created_at >= CURDATE() AND ok = 1").catch(() => null);
  const spent = Number(today?.spent ?? 0);
  const calls = Number(today?.calls ?? 0);
  const budget = num(s.daily_budget_inr, 100);
  const cap = num(s.daily_call_cap, 500);
  let reason: string | null = null;
  if (!flagOn) reason = "The AI assistant switch is off (Feature switches → AI assistant mode).";
  else if (provider === "none") reason = "No AI provider is selected.";
  else if (!configured) reason = `${providerKeyName(provider)} is not set on the server.`;
  else if (spent >= budget) reason = `Today's AI budget (₹${budget}) is used up. It resets at midnight.`;
  else if (calls >= cap) reason = `Today's AI call limit (${cap}) is reached. It resets at midnight.`;
  const model = (s[`${provider}_model` as "anthropic_model"] as string | undefined) ?? "";
  return { on: reason === null, reason, provider, configured, keyName: providerKeyName(provider), model, flagOn, autoReplyFlag, spentTodayInr: spent, budgetInr: budget, callsToday: calls, callCap: cap };
}

type CompleteOpts = {
  purpose: string;
  promptKey?: string;
  vars?: Record<string, string>;
  /** Used when no promptKey: raw texts. */
  system?: string;
  user?: string;
  maxTokens?: number;
  json?: boolean;
  temperature?: number;
  refType?: string;
  refId?: number;
  staffId?: number | null;
};

const off = (reason: string): AiResult => ({ ok: false, disabled: true, reason, text: "" });

async function logCall(o: CompleteOpts, row: { provider: ProviderId; model: string; pk?: string; pv?: number; tin: number; tout: number; cost: number; ms: number; ok: boolean; error?: string; red: number }) {
  await exec(
    "INSERT INTO sky_ai_calls (purpose, provider, model, prompt_key, prompt_version, tokens_in, tokens_out, cost_inr, latency_ms, ok, error, redactions, ref_type, ref_id, staff_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [o.purpose.slice(0, 60), row.provider, row.model.slice(0, 80), row.pk ?? null, row.pv ?? null, row.tin, row.tout, row.cost.toFixed(4), row.ms, row.ok ? 1 : 0, row.error?.slice(0, 300) ?? null, row.red, o.refType ?? null, o.refId ?? null, o.staffId ?? null],
  ).catch(() => undefined);
}

export async function aiComplete(o: CompleteOpts): Promise<AiResult> {
  try {
    const st = await aiStatus();
    if (!st.on) return off(st.reason ?? "AI is off");
    const s = await aiSettings();
    const provider = PROVIDER_MAP[st.provider];
    let system = o.system ?? "";
    let user = o.user ?? "";
    let maxTokens = o.maxTokens ?? 400;
    let pk: string | undefined;
    let pv: number | undefined;
    // Redact variables BEFORE they go into the template (and the final text again, to be safe).
    let red = 0;
    if (o.promptKey) {
      const p = await activePrompt(o.promptKey);
      if (!p) return off(`Prompt “${o.promptKey}” does not exist.`);
      const vars: Record<string, string> = {};
      for (const [k, v] of Object.entries(o.vars ?? {})) {
        const r = redactPII(v);
        red += r.count;
        vars[k] = r.text;
      }
      system = p.system;
      user = fillPrompt(p.user, vars);
      maxTokens = o.maxTokens ?? p.maxTokens;
      pk = p.key;
      pv = p.version;
    } else {
      const r = redactPII(user);
      red += r.count;
      user = r.text;
    }
    maxTokens = Math.max(16, Math.min(maxTokens, num(s.max_tokens, 600)));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    const t0 = Date.now();
    try {
      const out = await provider.complete({ system, user, maxTokens, temperature: o.temperature ?? 0.3, json: o.json, model: st.model || provider.defaultModel, signal: ctrl.signal }, providerKey(st.provider));
      const cost = estimateCostInr(st.model, out.tokensIn, out.tokensOut, num(s.inr_per_usd, 85));
      const ms = Date.now() - t0;
      await logCall(o, { provider: st.provider, model: st.model, pk, pv, tin: out.tokensIn, tout: out.tokensOut, cost, ms, ok: true, red });
      return { ok: true, text: out.text, tokensIn: out.tokensIn, tokensOut: out.tokensOut, costInr: cost, latencyMs: ms, provider: st.provider, model: st.model };
    } catch (e) {
      const msg = (e as Error)?.name === "AbortError" ? "The AI provider took too long" : String((e as Error)?.message ?? e);
      await logCall(o, { provider: st.provider, model: st.model, pk, pv, tin: 0, tout: 0, cost: 0, ms: Date.now() - t0, ok: false, error: msg, red });
      return { ok: false, reason: `The AI provider could not answer (${msg.slice(0, 120)}).`, text: "", provider: st.provider, model: st.model };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { ok: false, reason: "AI is unavailable right now.", text: "", disabled: true };
  }
}

/** Parses the first JSON object in a model answer. */
export function parseJsonLoose<T = Record<string, unknown>>(text: string): T | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as T;
  } catch {
    return null;
  }
}

/** Picks one label from a list. Falls back to disabled/ok:false when AI is off. */
export async function aiClassify(text: string, labels: string[], ref?: { refType?: string; refId?: number }): Promise<{ ok: boolean; label?: string; confidence?: number; reason?: string; disabled?: boolean }> {
  const r = await aiComplete({ purpose: "classify", promptKey: "classify_text", vars: { labels: labels.join(", "), text }, json: true, maxTokens: 80, ...ref });
  if (!r.ok) return { ok: false, reason: r.reason, disabled: r.disabled };
  const j = parseJsonLoose<{ label?: string; confidence?: number }>(r.text);
  const label = labels.find((l) => l.toLowerCase() === String(j?.label ?? "").toLowerCase());
  return label ? { ok: true, label, confidence: Number(j?.confidence ?? 0.5) } : { ok: false, reason: "The model did not return one of the allowed labels." };
}

export async function aiSummarise(text: string, ref?: { refType?: string; refId?: number }): Promise<AiResult> {
  return aiComplete({ purpose: "summarise", promptKey: "summarise_text", vars: { text }, ...ref });
}

/** Embeddings (OpenAI / Gemini). Anthropic has none → ok:false. Provided for future semantic search; nothing in the app depends on it yet. */
export async function aiEmbed(texts: string[]): Promise<{ ok: boolean; vectors: number[][]; reason?: string }> {
  const st = await aiStatus();
  if (!st.on) return { ok: false, vectors: [], reason: st.reason ?? "AI is off" };
  const provider = PROVIDER_MAP[st.provider];
  if (!provider.embed) return { ok: false, vectors: [], reason: `${provider.label} has no embeddings endpoint.` };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  const t0 = Date.now();
  try {
    const clean = texts.map((t) => redactPII(t).text.slice(0, 6000));
    const vectors = await provider.embed(clean, providerKey(st.provider), ctrl.signal);
    await logCall({ purpose: "embed" }, { provider: st.provider, model: "embedding", tin: 0, tout: 0, cost: 0, ms: Date.now() - t0, ok: true, red: 0 });
    return { ok: true, vectors };
  } catch (e) {
    await logCall({ purpose: "embed" }, { provider: st.provider, model: "embedding", tin: 0, tout: 0, cost: 0, ms: Date.now() - t0, ok: false, error: String((e as Error).message), red: 0 });
    return { ok: false, vectors: [], reason: "The AI provider could not embed the text." };
  } finally {
    clearTimeout(timer);
  }
}
