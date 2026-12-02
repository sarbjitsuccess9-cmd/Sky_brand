export const RETURN_REASONS = ["Size doesn't fit", "Damaged in transit", "Not as described", "Wrong item sent", "Quality issue", "Changed my mind", "Other"] as const;
export const RETURN_STATUSES = ["requested", "approved", "picked_up", "refunded", "rejected"] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];
export const RETURN_LABEL: Record<ReturnStatus, string> = {
  requested: "Requested",
  approved: "Approved",
  picked_up: "Picked up",
  refunded: "Refunded",
  rejected: "Rejected",
};
export const RETURN_NEXT: Record<ReturnStatus, ReturnStatus[]> = {
  requested: ["approved", "rejected"],
  approved: ["picked_up", "refunded", "rejected"],
  picked_up: ["refunded", "rejected"],
  refunded: [],
  rejected: [],
};
