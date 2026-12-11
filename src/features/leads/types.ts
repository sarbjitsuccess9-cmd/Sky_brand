// Client-safe shapes and constants for the Leads CRM (no server imports). Docs: docs/modules/leads.md

export type Stage = { stage_key: string; label: string; color: string; kind: "open" | "won" | "lost"; sort_order: number; is_active: number };
export type Source = { source_key: string; label: string; sla_minutes: number; default_role_key: string | null; monthly_cost: number; is_active: number; sort_order: number };

export type LeadRow = {
  id: number;
  source_key: string;
  source_ref: string | null;
  interest: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  city: string | null;
  state: string | null;
  message: string | null;
  member_role: string | null;
  member_id: number | null;
  stage_key: string;
  score: number;
  priority: number;
  value_estimate: number | null;
  won_value: number | null;
  lost_reason: string | null;
  owner_staff_id: number | null;
  owner_name: string | null;
  assigned_at: string | null;
  first_response_at: string | null;
  sla_due_at: string | null;
  sla_breached_at: string | null;
  next_followup_at: string | null;
  last_activity_at: string;
  dup_of: number | null;
  enquiry_id: number | null;
  created_at: string;
  closed_at: string | null;
  tags: string | null; // comma list
};

export const PRIORITIES = [
  { value: 1, label: "Low" },
  { value: 2, label: "Normal" },
  { value: 3, label: "High" },
] as const;
export const priorityLabel = (p: number) => PRIORITIES.find((x) => x.value === p)?.label ?? "Normal";

export const ACTIVITY_KINDS = ["note", "call", "email", "whatsapp", "meeting"] as const;
export const ACTIVITY_LABEL: Record<string, string> = {
  created: "Lead arrived",
  note: "Note",
  call: "Call",
  email: "E-mail",
  whatsapp: "WhatsApp",
  meeting: "Meeting",
  stage: "Stage",
  assign: "Owner",
  score: "Score",
  tag: "Tag",
  task: "Follow-up",
  merge: "Merged",
  import: "Imported",
  system: "System",
};

export const SCORE_FIELDS = [
  { key: "has_phone", label: "Gave a phone number", ops: ["yes", "no"] },
  { key: "has_email", label: "Gave an e-mail", ops: ["yes", "no"] },
  { key: "has_company", label: "Named a company", ops: ["yes", "no"] },
  { key: "member", label: "Is already a Sky member", ops: ["yes", "no"] },
  { key: "message_length", label: "Message length (characters)", ops: ["gte", "lte"] },
  { key: "value", label: "Estimated value (₹)", ops: ["gte", "lte"] },
  { key: "source", label: "Source", ops: ["eq", "neq", "in"] },
  { key: "interest", label: "Interest", ops: ["eq", "neq", "in"] },
  { key: "city", label: "City", ops: ["eq", "in"] },
  { key: "state", label: "State", ops: ["eq", "in"] },
  { key: "tag", label: "Has tag", ops: ["eq", "in"] },
] as const;
export const OP_LABEL: Record<string, string> = { yes: "is yes", no: "is no", gte: "is at least", lte: "is at most", eq: "is", neq: "is not", in: "is one of", contains: "contains" };

export const INTERESTS = ["seller", "distributor", "franchise", "white_label", "affiliate", "investor", "support", "plan", "documents", "advertising", "other"] as const;

export const scoreTone = (n: number): "ok" | "warn" | "muted" => (n >= 60 ? "ok" : n >= 30 ? "warn" : "muted");
export const scoreLabel = (n: number) => (n >= 60 ? "Hot" : n >= 30 ? "Warm" : "Cold");

/** Filters understood by the list, the board, the CSV export and saved views. */
export type LeadFilters = {
  q?: string;
  stage?: string;
  source?: string;
  owner?: string; // staff id, "none" (unassigned) or "me"
  tag?: string;
  priority?: string;
  state?: string;
  overdue?: string; // "1" → SLA breached or follow-up overdue
  dup?: string; // "1" → duplicates only
  min?: string; // minimum score
  from?: string; // YYYY-MM-DD
  to?: string;
  open?: string; // "1" → only open stages
};
export const FILTER_KEYS: (keyof LeadFilters)[] = ["q", "stage", "source", "owner", "tag", "priority", "state", "overdue", "dup", "min", "from", "to", "open"];
