// Pure helpers (client + server safe): what a partner may see of an enquiry. Nothing here touches the database.
import { redactContacts } from "@/features/privacy/redact";

export const BUDGET_BANDS = [
  { key: "under_5k", label: "Under ₹5,000" },
  { key: "5k_25k", label: "₹5,000 – ₹25,000" },
  { key: "25k_1l", label: "₹25,000 – ₹1 lakh" },
  { key: "1l_5l", label: "₹1 – ₹5 lakh" },
  { key: "above_5l", label: "Above ₹5 lakh" },
  { key: "not_sure", label: "Not sure yet" },
] as const;
export const URGENCIES = [
  { key: "now", label: "As soon as possible" },
  { key: "this_week", label: "This week" },
  { key: "this_month", label: "This month" },
  { key: "exploring", label: "Just exploring" },
] as const;
export const budgetLabel = (k: string | null) => BUDGET_BANDS.find((b) => b.key === k)?.label ?? null;
export const urgencyLabel = (k: string | null) => URGENCIES.find((b) => b.key === k)?.label ?? null;

/** "rahul kumar sharma" → "Rahul". Only letters survive; never the surname. */
export function firstNameOf(full: string): string {
  const w = String(full ?? "").trim().split(/\s+/)[0] ?? "";
  const clean = w.replace(/[^\p{L}'-]/gu, "").slice(0, 30);
  return clean ? clean[0]!.toUpperCase() + clean.slice(1).toLowerCase() : "Customer";
}

/** Free text with phone numbers, e-mails, messaging links and handles replaced — safe to show to a partner. */
export function scrubText(text: string, max = 800): string {
  return redactContacts(String(text ?? "").trim().slice(0, max * 2)).text.slice(0, max);
}

/** Strings inside a details object are scrubbed too (numbers and booleans pass through). */
export function scrubDetails(d: unknown, depth = 0): unknown {
  if (typeof d === "string") return scrubText(d, 300);
  if (Array.isArray(d) && depth < 3) return d.slice(0, 30).map((x) => scrubDetails(x, depth + 1));
  if (d && typeof d === "object" && depth < 3)
    return Object.fromEntries(Object.entries(d as Record<string, unknown>).slice(0, 30).map(([k, v]) => [k.slice(0, 40), scrubDetails(v, depth + 1)]));
  return typeof d === "number" || typeof d === "boolean" ? d : null;
}

/** The ONLY shape of an enquiry a partner receives before and after picking. No phone, e-mail, surname or account id. */
export type PartnerCard = {
  enquiryId: number;
  code: string;
  firstName: string;
  need: string;
  category: string;
  categoryLabel: string;
  city: string | null;
  state: string | null;
  budget: string | null;
  urgency: string | null;
  postedAt: string;
  offeredAt: string | null;
  expiresAt: string | null;
  credits: number;
  /** offered = can be picked · picked = this partner owns it · closed = taken by someone else / ended */
  status: "offered" | "picked" | "released" | "closed";
  canPick: boolean;
  blockedReason: string | null;
  threadId: number | null;
  /** Structured answers from the requester (already scrubbed) — only after the partner picked it. */
  details: Record<string, unknown> | null;
};
