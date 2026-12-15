// Admin-generated leads — shapes and constants shared by server and client code (no server-only imports).
import { planRank } from "@/features/home/planRank";
import type { MemberRole } from "../config";

export const MEMBER_ROLES: MemberRole[] = ["entrepreneur", "vendor", "retailer"];
export const ROLE_LABEL: Record<MemberRole, string> = { entrepreneur: "Entrepreneur", vendor: "B2B seller", retailer: "Retail seller" };

export const ASSIGN_MODES = {
  claim: { label: "First come, first claimed", hint: "Everyone in the audience sees the lead; the first to claim it (up to the limit you set) gets it." },
  round_robin: { label: "Round-robin", hint: "One member at a time, in turn (whoever has had the fewest leads today goes first). If they decline or don't answer in time, it moves to the next." },
  fixed: { label: "Fixed — to one named member", hint: "Goes only to the member you name (per lead in a CSV, or the first hand-picked member)." },
} as const;
export type AssignMode = keyof typeof ASSIGN_MODES;

export const CONTACT_POLICIES = {
  on_claim: { label: "Reveal phone & e-mail once claimed", hint: "Members see first name, need, city and budget only. Contact opens the moment they claim or accept." },
  masked: { label: "Keep contact hidden — Sky connects them", hint: "Even after claiming, the member sees masked contact. They tap \"Introduce us\" and the Sky team connects the call." },
} as const;
export type ContactPolicy = keyof typeof CONTACT_POLICIES;

export const BATCH_STATUS_TONE: Record<string, "ok" | "warn" | "muted" | "brand" | "sale"> = { draft: "muted", scheduled: "brand", live: "ok", paused: "warn", done: "muted", cancelled: "sale" };
export const OFFER_STATE_TONE: Record<string, "ok" | "warn" | "muted" | "brand" | "sale"> = { offered: "brand", claimed: "ok", declined: "muted", expired: "warn", withdrawn: "muted" };

/** Who a send reaches. Empty arrays mean "any". */
export type AudienceFilter = {
  roles: MemberRole[];
  categories: string[];
  types: string[];
  plans: string[]; // tier keys: spark … empire
  states: string[];
  cities: string[];
  picked: string[]; // "role:id" — when set, only these members (still subject to the other filters unless pickedOnly)
  exclude: string[]; // "role:id"
  pickedOnly: boolean;
};
export const emptyFilter = (): AudienceFilter => ({ roles: [], categories: [], types: [], plans: [], states: [], cities: [], picked: [], exclude: [], pickedOnly: false });

export type AudMember = {
  role: MemberRole;
  id: number;
  name: string;
  business: string | null;
  plan: string; // tier key (cap key)
  state: string | null;
  city: string | null;
  category: string | null;
  type: string | null;
};
export const memberKey = (m: { role: string; id: number }) => `${m.role}:${m.id}`;

export const TIERS = ["spark", "ignite", "ascend", "summit", "titan", "empire"] as const;
/** Cap key for a member: entrepreneurs by plan tier (legacy plan names map to the closest tier), sellers by their role. */
export function capKey(role: string, plan: string | null | undefined): string {
  if (role === "vendor" || role === "retailer") return role;
  const r = planRank(plan);
  return TIERS[Math.max(0, Math.min(TIERS.length, r) - 1)] ?? "spark";
}

export const humanize = (s: string | null | undefined) => (s ? s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\w/, (c) => c.toUpperCase()) : "");
export const slugKey = (s: string | null | undefined) => String(s ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** Budget bands shown to members. */
export const BUDGET_BANDS: { key: string; label: string }[] = [
  { key: "", label: "Not shared" },
  { key: "under_5k", label: "Under ₹5,000" },
  { key: "5k_25k", label: "₹5,000 – ₹25,000" },
  { key: "25k_1l", label: "₹25,000 – ₹1 lakh" },
  { key: "1l_5l", label: "₹1 – ₹5 lakh" },
  { key: "above_5l", label: "Above ₹5 lakh" },
];
export const budgetLabel = (k: string | null | undefined) => BUDGET_BANDS.find((b) => b.key === k)?.label ?? (k ? k : "Not shared");

/** CSV columns the importer understands (first match wins). */
export const CSV_ALIASES: Record<string, string[]> = {
  name: ["full_name", "lead", "lead_name", "customer", "contact_name"],
  phone: ["mobile", "phone_number", "contact", "whatsapp", "mobile_number"],
  email: ["e_mail", "email_id", "mail"],
  city: ["town", "location"],
  state: ["region", "province"],
  category: ["business_category", "segment", "industry", "need_category"],
  need: ["requirement", "interest", "looking_for", "need_text", "enquiry"],
  budget: ["budget_band", "amount", "budget_range"],
  brief: ["note_for_member", "public_note", "description"],
  notes: ["internal_note", "admin_note", "remarks"],
  assign_to: ["member", "assign", "assigned_to", "to"],
};
export const CSV_SAMPLE = "name,phone,email,city,state,category,need,budget,brief,assign_to\nAsha Menon,9876501234,asha@example.in,Pune,Maharashtra,furniture_store,Needs 20 office chairs for a new clinic,25k_1l,Wants a quote this week,\n";
