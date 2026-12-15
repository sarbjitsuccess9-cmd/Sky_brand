// Client-safe shapes and constants for documentation management (no server imports). Docs: docs/modules/docmgmt.md

export const CASE_STATUSES = ["new", "collecting", "review", "filing", "done", "on_hold", "cancelled"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];
export const STATUS_LABEL: Record<string, string> = { new: "Received", collecting: "Collecting papers", review: "In review", filing: "Filed — with the authority", done: "Completed", on_hold: "On hold", cancelled: "Cancelled" };
export const CLIENT_STATUS_LABEL: Record<string, string> = {
  new: "We've received your request",
  collecting: "We need a few papers from you",
  review: "Our advisor is checking everything",
  filing: "Filed — waiting for the authority",
  done: "All done",
  on_hold: "Paused — we'll tell you what's needed",
  cancelled: "Cancelled",
};
export const STATUS_TONE: Record<string, "warn" | "brand" | "ok" | "muted" | "sale"> = { new: "warn", collecting: "sale", review: "brand", filing: "brand", done: "ok", on_hold: "muted", cancelled: "muted" };
/** The steps a client sees in the tracker, in order. */
export const TRACK_STEPS: { key: CaseStatus; label: string }[] = [
  { key: "new", label: "Received" },
  { key: "collecting", label: "Your papers" },
  { key: "review", label: "Review" },
  { key: "filing", label: "Filed" },
  { key: "done", label: "Done" },
];
export const stepIndex = (s: string) => Math.max(0, TRACK_STEPS.findIndex((x) => x.key === s));
export const isOpenStatus = (s: string) => !["done", "cancelled"].includes(s);

export const ITEM_STATUSES = ["pending", "uploaded", "accepted", "rejected", "na"] as const;
export const ITEM_LABEL: Record<string, string> = { pending: "Needed", uploaded: "Uploaded", accepted: "Accepted", rejected: "Needs a fix", na: "Not needed" };
export const ITEM_TONE: Record<string, "warn" | "brand" | "ok" | "sale" | "muted"> = { pending: "warn", uploaded: "brand", accepted: "ok", rejected: "sale", na: "muted" };

export const CATEGORIES = ["registration", "tax", "ip", "licence", "company", "other"] as const;
export const CATEGORY_LABEL: Record<string, string> = { registration: "Registration", tax: "Tax", ip: "Brand & IP", licence: "Licence", company: "Company", other: "Other" };
export const RECURRENCES = ["none", "monthly", "quarterly", "yearly"] as const;
export const RECUR_LABEL: Record<string, string> = { none: "One-off", monthly: "Every month", quarterly: "Every quarter", yearly: "Every year" };
export const ESIGN_LABEL: Record<string, string> = { not_required: "Not needed", not_sent: "Needs signing (not sent)", sent: "Sent for signing", signed: "Signed", declined: "Declined" };
export const REMINDER_KINDS = ["due", "expiry", "renewal", "followup", "custom"] as const;

export const ALLOWED_EXT: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv", txt: "text/plain", zip: "application/zip",
};
export const MAX_FILE_BYTES = 15 * 1024 * 1024;

export type CaseRow = {
  id: number; code: string; type_id: number; type_code: string; type_name: string; category: string; client_role: string; client_id: number; client_name: string | null; title: string; status: string; priority: number;
  assignee_kind: "staff" | "pro" | null; assignee_id: number | null; assignee_name: string | null; assigned_at: string | null; due_at: string | null; fee: number; fee_status: string; registration_id: number | null;
  reference_no: string | null; renewal_due_at: string | null; esign_required: number; esign_status: string; created_at: string; updated_at: string; completed_at: string | null;
  items_total: number; items_done: number; items_pending: number;
};
