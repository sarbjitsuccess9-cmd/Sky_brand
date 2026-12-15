// Client-safe shapes and labels for the professional partner network. Docs: docs/modules/pros.md

export const PRO_STATUSES = ["pending", "verified", "rejected", "suspended"] as const;
export type ProStatus = (typeof PRO_STATUSES)[number];
export const PRO_STATUS_LABEL: Record<ProStatus, string> = { pending: "Waiting for review", verified: "Verified", rejected: "Not approved", suspended: "Paused" };
export const PRO_STATUS_TONE: Record<ProStatus, "warn" | "ok" | "sale" | "muted"> = { pending: "warn", verified: "ok", rejected: "sale", suspended: "muted" };

export type Stage = { key: string; label: string };
export const DEFAULT_STAGES: Stage[] = [
  { key: "intake", label: "Intake" },
  { key: "working", label: "In progress" },
  { key: "review", label: "Client review" },
  { key: "done", label: "Done" },
];

export const CASE_STATUSES = ["open", "won", "closed", "released"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];
export const QUOTE_STATUSES = ["draft", "sent", "accepted", "declined", "invoiced", "paid"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export const QUOTE_LABEL: Record<QuoteStatus, string> = { draft: "Draft", sent: "Sent", accepted: "Accepted", declined: "Declined", invoiced: "Invoiced", paid: "Paid" };

export const KYC_KINDS = [
  { key: "licence", label: "Licence / membership certificate" },
  { key: "id_proof", label: "ID proof" },
  { key: "pan", label: "PAN card" },
  { key: "address", label: "Address proof" },
  { key: "photo", label: "Your photo" },
  { key: "other", label: "Something else" },
] as const;

export const SERVICE_AREAS = [
  { key: "india", label: "Anywhere in India (online)" },
  { key: "state", label: "My state only" },
  { key: "city", label: "My city only" },
] as const;

export const BUDGET_LABEL: Record<string, string> = { under_5k: "Under ₹5,000", "5k_25k": "₹5,000 – ₹25,000", "25k_1l": "₹25,000 – ₹1 lakh", "1l_5l": "₹1 – 5 lakh", above_5l: "Above ₹5 lakh" };
export const URGENCY_LABEL: Record<string, string> = { now: "Needs help now", this_week: "This week", this_month: "This month", exploring: "Just exploring" };

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type ProNavItem = { href: string; label: string };
export const PRO_NAV: ProNavItem[] = [
  { href: "/pro", label: "Home" },
  { href: "/pro/leads", label: "Enquiries" },
  { href: "/pro/cases", label: "My cases" },
  { href: "/pro/messages", label: "Messages" },
  { href: "/pro/earnings", label: "Earnings" },
  { href: "/pro/plan", label: "Plan & credits" },
  { href: "/pro/reviews", label: "Reviews" },
  { href: "/pro/profile", label: "Profile" },
];

export const slugKey = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);

/** "Label" lines → stages. A line may be "key|Label"; otherwise the key is made from the label. */
export function parseStages(text: string): Stage[] {
  const out: Stage[] = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const [a, b] = t.includes("|") ? t.split("|", 2) : [null, t];
    const label = (b ?? t).trim().slice(0, 40);
    const key = slugKey(a ?? label);
    if (key && label && !out.some((s) => s.key === key)) out.push({ key, label });
  }
  return out.slice(0, 12);
}
export const stagesToText = (st: Stage[] | null) => (st ?? []).map((s) => `${s.key}|${s.label}`).join("\n");

/** Checklists: lines are tasks for every case; "cat_key: task" lines only for that enquiry category. */
export function parseChecklists(text: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const m = /^([a-z0-9_]{2,30}):\s*(.+)$/.exec(t);
    const key = m ? m[1]! : "*";
    (out[key] ??= []).push((m ? m[2]! : t).slice(0, 200));
  }
  return out;
}
export function checklistsToText(c: Record<string, string[]> | null): string {
  if (!c) return "";
  return Object.entries(c).flatMap(([k, items]) => items.map((i) => (k === "*" ? i : `${k}: ${i}`))).join("\n");
}
