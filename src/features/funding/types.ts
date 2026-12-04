// Shared (client + server) constants and view types for Funding & loans. Docs: docs/modules/funding.md

export const FUNDING_ROLES = ["entrepreneur", "vendor", "retailer", "network", "franchise"] as const;
export type FundingRole = (typeof FUNDING_ROLES)[number];

/** Where each panel's Funding page lives (used for revalidation and notification links). */
export const FUNDING_PATH: Record<FundingRole, string> = {
  entrepreneur: "/engine/funding",
  vendor: "/seller/funding",
  retailer: "/seller/funding",
  network: "/network/funding",
  franchise: "/franchise/funding",
};
export const ROLE_LABEL: Record<FundingRole, string> = {
  entrepreneur: "Entrepreneur",
  vendor: "B2B seller",
  retailer: "Retail seller",
  network: "Network member",
  franchise: "Franchise owner",
};

export const STATUSES = [
  "submitted",
  "agent_call",
  "eligibility_review",
  "eligible",
  "not_eligible",
  "documents_requested",
  "documents_received",
  "approved",
  "rejected",
  "disbursed",
  "closed",
] as const;
export type LoanStatus = (typeof STATUSES)[number];
/** Finished states: the application is no longer "open". */
export const TERMINAL: LoanStatus[] = ["not_eligible", "rejected", "disbursed", "closed"];
/** Finished states that did not work out, so the member waits REAPPLY_DAYS before applying again. */
export const BLOCKING: LoanStatus[] = ["not_eligible", "rejected"];
export const REAPPLY_DAYS = 15;

export const STATUS_LABEL: Record<LoanStatus, string> = {
  submitted: "Application received",
  agent_call: "Agent will call you",
  eligibility_review: "Checking eligibility",
  eligible: "Eligible",
  not_eligible: "Not eligible right now",
  documents_requested: "Documents needed",
  documents_received: "Documents received",
  approved: "Approved",
  rejected: "Not approved",
  disbursed: "Disbursed",
  closed: "Closed",
};
export const ELIGIBILITY = ["untagged", "eligible", "not_eligible"] as const;
export type Eligibility = (typeof ELIGIBILITY)[number];

export const PURPOSES = ["Working capital", "Buy inventory / raw material", "Expand my business", "Buy machinery or equipment", "Marketing & growth", "Open a new outlet", "Other"];
export const BUSINESS_TYPES = ["Sole proprietorship", "Partnership", "Private limited", "LLP", "Franchise outlet", "Retail shop", "Wholesale / trading", "Manufacturing", "Services", "Other"];

/** The steps of the member timeline, in order. */
export const TIMELINE = ["Applied", "Agent call", "Eligibility", "Documents", "Decision", "Payout"] as const;
export function timelineStep(status: LoanStatus): { index: number; failed: boolean; done: boolean } {
  switch (status) {
    case "submitted": return { index: 0, failed: false, done: false };
    case "agent_call": return { index: 1, failed: false, done: false };
    case "eligibility_review": return { index: 2, failed: false, done: false };
    case "eligible": return { index: 2, failed: false, done: true };
    case "not_eligible": return { index: 2, failed: true, done: false };
    case "documents_requested": return { index: 3, failed: false, done: false };
    case "documents_received": return { index: 3, failed: false, done: true };
    case "approved": return { index: 4, failed: false, done: true };
    case "rejected": return { index: 4, failed: true, done: false };
    case "disbursed": return { index: 5, failed: false, done: true };
    default: return { index: 0, failed: false, done: false };
  }
}

export type ProductView = {
  id: number;
  slug: string;
  title: string;
  blurb: string;
  min_amount: number;
  max_amount: number;
  min_tenure: number;
  max_tenure: number;
  indicative_rate: string | null;
  badge: string | null;
};
export type DocView = { id: number; title: string; note: string | null; requested_by: string | null; file_url: string | null; status: "requested" | "uploaded" | "accepted" | "rejected"; review_note: string | null; source: "application" | "request"; requested_at: string; uploaded_at: string | null };
export type MsgView = { id: number; sender: "member" | "agent" | "lender" | "system"; sender_name: string | null; body: string; created_at: string; unread: boolean };
export type EventView = { id: number; event: string; detail: string | null; created_at: string };
export type AppView = {
  id: number;
  ref: string;
  status: LoanStatus;
  purpose: string;
  amount_requested: number;
  tenure_months: number;
  amount_allotted: number | null;
  lender: { name: string; logo: string | null } | null;
  assigned_agent: string | null;
  decision_note: string | null;
  decided_at: string | null;
  reapply_after: string | null;
  created_at: string;
  aadhaar_masked: string;
  pan_masked: string;
  contact_phone: string;
  docs: DocView[];
  messages: MsgView[];
  events: EventView[];
};
export type Prefill = { name: string; phone: string; email: string; business: string; city: string; years: string };
export type FundingView = {
  products: ProductView[];
  current: AppView | null; // newest application
  past: { id: number; ref: string; status: LoanStatus; amount_requested: number; amount_allotted: number | null; created_at: string }[];
  canApply: boolean;
  blockedUntil: string | null; // YYYY-MM-DD when a rejected / not-eligible application blocks re-applying
  unread: number;
  prefill: Prefill;
  /** The last 6 full months, newest first, for the turnover fields (e.g. "Nov 2026"). */
  turnoverMonths: string[];
};
export type FundingActionResult = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;
