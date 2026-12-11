// PII redaction applied to everything that leaves the server for an AI provider or an external webhook. Pure, no I/O.
// Replaces e-mail addresses, phone numbers, Aadhaar / PAN / GSTIN / card / bank-like numbers, OTP-ish codes, and URLs with query tokens.
const RULES: { name: string; re: RegExp; to: string }[] = [
  { name: "email", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, to: "[email]" },
  { name: "pan", re: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, to: "[pan]" },
  { name: "gstin", re: /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g, to: "[gstin]" },
  { name: "card", re: /\b(?:\d[ -]?){13,19}\b/g, to: "[number]" },
  { name: "aadhaar", re: /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, to: "[id-number]" },
  { name: "phone", re: /(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, to: "[phone]" },
  { name: "phone-intl", re: /\+\d{1,3}[\s-]?\d{6,12}\b/g, to: "[phone]" },
  { name: "otp", re: /\b(?:otp|code|pin)\s*(?:is|:)?\s*\d{4,8}\b/gi, to: "[code]" },
  { name: "token-url", re: /https?:\/\/\S*[?&](?:token|key|secret|code|sig)=\S+/gi, to: "[link]" },
];

export type Redacted = { text: string; count: number };
export function redactPII(input: string | null | undefined): Redacted {
  let text = String(input ?? "");
  let count = 0;
  for (const r of RULES) {
    text = text.replace(r.re, () => {
      count++;
      return r.to;
    });
  }
  return { text, count };
}

/** Deep-redacts every string inside a JSON-like value (used for outbound webhook bodies). */
export function redactDeep<T>(v: T): { value: T; count: number } {
  let count = 0;
  const walk = (x: unknown): unknown => {
    if (typeof x === "string") {
      const r = redactPII(x);
      count += r.count;
      return r.text;
    }
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, val]) => [k, walk(val)]));
    return x;
  };
  return { value: walk(v) as T, count };
}
