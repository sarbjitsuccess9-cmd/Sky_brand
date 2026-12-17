// Client-safe constants and shapes for Opportunities / hiring. Docs: docs/modules/opportunities.md

export const STAGES = ["applied", "sky_screening", "shortlisted", "company_hr", "interview", "offer", "hired", "rejected", "withdrawn"] as const;
export type Stage = (typeof STAGES)[number];
/** Stages a live candidate moves through, in order. */
export const FLOW: Stage[] = ["applied", "sky_screening", "shortlisted", "company_hr", "interview", "offer", "hired"];
export const CLOSED_STAGES: Stage[] = ["hired", "rejected", "withdrawn"];

export const STAGE_LABEL: Record<Stage, string> = {
  applied: "Applied",
  sky_screening: "Sky HR screening",
  shortlisted: "Shortlisted",
  company_hr: "Company HR round",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};
/** What the candidate sees on their own page. */
export const STAGE_FOR_CANDIDATE: Record<Stage, string> = {
  applied: "Application received",
  sky_screening: "Sky HR is reviewing you",
  shortlisted: "You are shortlisted",
  company_hr: "Company HR round",
  interview: "Interview stage",
  offer: "Offer stage",
  hired: "You are hired",
  rejected: "Not selected this time",
  withdrawn: "You withdrew",
};
export const STAGE_TONE: Record<Stage, "muted" | "brand" | "warn" | "ok" | "sale" | "dark"> = {
  applied: "muted", sky_screening: "warn", shortlisted: "brand", company_hr: "brand", interview: "brand", offer: "ok", hired: "ok", rejected: "sale", withdrawn: "muted",
};

export const JOB_KINDS = ["job", "internship", "freelance", "gig", "contract"] as const;
export type JobKind = (typeof JOB_KINDS)[number];
export const KIND_LABEL: Record<JobKind, string> = { job: "Job", internship: "Internship", freelance: "Freelance", gig: "Gig", contract: "Contract" };

export const CATEGORIES: [string, string][] = [
  ["sales", "Sales & business development"], ["marketing", "Marketing & growth"], ["operations", "Operations & logistics"],
  ["customer-support", "Customer support"], ["design", "Design & creative"], ["engineering", "Engineering & data"],
  ["content", "Content & writing"], ["finance", "Finance & accounts"], ["hr", "HR & recruitment"], ["retail", "Retail & store"],
  ["teaching", "Teaching & training"], ["general", "Other"], ["talent-pool", "Open application"],
];
export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(CATEGORIES);

export const LOCATION_MODES = ["onsite", "remote", "hybrid"] as const;
export const MODE_LABEL: Record<string, string> = { onsite: "On-site", remote: "Remote", hybrid: "Hybrid" };
export const PAY_PERIODS = ["hour", "day", "month", "year", "project", "unpaid"] as const;
export const PERIOD_LABEL: Record<string, string> = { hour: "per hour", day: "per day", month: "per month", year: "per year", project: "per project", unpaid: "unpaid" };

export const JOB_STATUSES = ["draft", "pending", "open", "paused", "closed", "rejected"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
export const JOB_STATUS_TONE: Record<JobStatus, "muted" | "brand" | "warn" | "ok" | "sale"> = { draft: "muted", pending: "warn", open: "ok", paused: "muted", closed: "muted", rejected: "sale" };

export const ROUND_KINDS = ["sky_hr", "company_hr", "technical", "final"] as const;
export const ROUND_LABEL: Record<string, string> = { sky_hr: "Sky HR call", company_hr: "Company HR round", technical: "Skills / technical round", final: "Final round" };
export const INTERVIEW_MODES = ["phone", "video", "onsite"] as const;

/** Where a plan stands on hiring (defaults; admin overrides in sky_hiring_settings). */
export const DEFAULT_LIMITS: Record<string, number> = { spark: 1, ignite: 3, ascend: 8, summit: 20, titan: 40, empire: 100 };

export type JobCard = {
  id: number; slug: string; title: string; kind: JobKind; category: string; summary: string | null;
  company_name: string; company_logo: string | null; owner_kind: "sky" | "entrepreneur";
  location_mode: string; city: string | null; state: string | null;
  pay_min: number | null; pay_max: number | null; pay_period: string; show_pay: number;
  openings: number; experience_min: number; hire_mode: "sky" | "direct"; is_featured: number; posted_at: string | null; skills: string | null;
};

export type ActionState = { ok?: boolean; error?: string; message?: string; id?: number; token?: string; at?: number } | undefined;

export function payLine(j: Pick<JobCard, "pay_min" | "pay_max" | "pay_period" | "show_pay">): string | null {
  if (!j.show_pay || j.pay_period === "unpaid") return j.pay_period === "unpaid" ? "Unpaid" : null;
  const f = (n: number) => (n >= 100000 ? `${+(n / 100000).toFixed(2)}L` : n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));
  const a = j.pay_min ? Number(j.pay_min) : 0, b = j.pay_max ? Number(j.pay_max) : 0;
  if (!a && !b) return null;
  const range = a && b && a !== b ? `₹${f(a)} to ₹${f(b)}` : `₹${f(a || b)}`;
  return `${range} ${PERIOD_LABEL[j.pay_period] ?? ""}`.trim();
}

export function whereLine(j: Pick<JobCard, "location_mode" | "city" | "state">): string {
  if (j.location_mode === "remote") return "Remote";
  const place = [j.city, j.state].filter(Boolean).join(", ");
  return place ? `${place}${j.location_mode === "hybrid" ? " (hybrid)" : ""}` : MODE_LABEL[j.location_mode] ?? "";
}
