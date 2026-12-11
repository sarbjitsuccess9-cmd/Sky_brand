// Client-safe AI shapes.
export const PROVIDERS = ["none", "anthropic", "openai", "gemini"] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export type AiResult = {
  ok: boolean;
  /** true when AI is simply off (no provider / key / switch / budget) — never an error for the caller */
  disabled?: boolean;
  reason?: string;
  text: string;
  tokensIn?: number;
  tokensOut?: number;
  costInr?: number;
  latencyMs?: number;
  provider?: ProviderId;
  model?: string;
};

export type AiStatus = {
  on: boolean;
  reason: string | null;
  provider: ProviderId;
  configured: boolean;
  keyName: string | null;
  model: string;
  flagOn: boolean;
  autoReplyFlag: boolean;
  spentTodayInr: number;
  budgetInr: number;
  callsToday: number;
  callCap: number;
};
