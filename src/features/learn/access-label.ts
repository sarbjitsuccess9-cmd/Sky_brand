// Pure helpers (safe in server and client code): how a course's access model is shown as a badge.
import { PLAN_LABEL, type PlanTier } from "@/features/home/planRank";
import { formatINR } from "@/lib/format";

export type Access = "free" | "paid" | "included_in_plan" | "members_only";
export const ACCESS_OPTIONS: { value: Access; label: string; hint: string }[] = [
  { value: "free", label: "Free", hint: "Anyone who signs in can start." },
  { value: "paid", label: "Paid", hint: "Buy once with Razorpay / call-back." },
  { value: "included_in_plan", label: "Included in a plan", hint: "Auto-enrols entrepreneurs on the chosen plan or higher (others can still buy if a price is set)." },
  { value: "members_only", label: "Members only", hint: "Auto-enrols the chosen member types (others can buy if a price is set)." },
];

/** Member types a course can be opened to. "network" = MLM members (m_vendor_list). */
export const MEMBER_ROLES = [
  { role: "entrepreneur", label: "Entrepreneurs" },
  { role: "network", label: "MLM members" },
  { role: "customer", label: "Shoppers" },
  { role: "vendor", label: "B2B sellers" },
  { role: "retailer", label: "Retail sellers" },
  { role: "franchise", label: "Franchise owners" },
] as const;
const ROLE_NOUN: Record<string, string> = Object.fromEntries(MEMBER_ROLES.map((r) => [r.role, r.label]));

export const parseRoles = (v: unknown): string[] =>
  String(v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s in ROLE_NOUN);

export const planName = (id: string | null | undefined) => PLAN_LABEL[String(id) as PlanTier] ?? (id ? id.charAt(0).toUpperCase() + id.slice(1) : "a plan");

export type AccessFields = { access: Access; price: number; min_plan: string | null; members_roles: string[] };
export type Badge = { label: string; tone: "free" | "paid" | "plan" | "members" };

/** "Free" · "₹1,999" · "Included in Ignite+" · "For MLM members". */
export function accessBadge(c: AccessFields): Badge {
  if (c.access === "included_in_plan") return { label: `Included in ${planName(c.min_plan)}+`, tone: "plan" };
  if (c.access === "members_only") {
    const names = c.members_roles.map((r) => ROLE_NOUN[r]).filter(Boolean);
    return { label: names.length ? `For ${names.slice(0, 2).join(" & ")}` : "Members only", tone: "members" };
  }
  return c.price > 0 ? { label: formatINR(c.price), tone: "paid" } : { label: "Free", tone: "free" };
}
export const BADGE_CLASS: Record<Badge["tone"], string> = {
  free: "bg-ok text-white",
  paid: "bg-white text-ink",
  plan: "bg-gradient-to-r from-brand to-glow text-white",
  members: "bg-violet text-white",
};
