// Reviews & ratings — shared types (client-safe).
export type ReviewTarget = "product" | "business" | "course" | "service" | "webinar" | "consultant";
export const REVIEW_TARGETS: ReviewTarget[] = ["product", "business", "course", "service", "webinar", "consultant"];
export type ReviewStatus = "pending" | "published" | "hidden";

/** What a review points at. `role` is only used for business reviews: entrepreneur | vendor | retailer | sky. */
export type TargetRef = { type: ReviewTarget; id: number; role?: string };

export type Summary = { avg: number; count: number; bayes: number; dist: [number, number, number, number, number] };

export type ReviewRow = {
  id: number;
  target_type: ReviewTarget;
  target_role: string;
  target_id: number;
  reviewer_role: string;
  reviewer_id: number;
  reviewer_name: string;
  verified: number;
  rating: number;
  title: string | null;
  body: string | null;
  photos: string[];
  status: ReviewStatus;
  reply_body: string | null;
  reply_at: string | null;
  helpful_count: number;
  report_count: number;
  created_at: string;
  source: "sky" | "legacy"; // legacy = product_reviews
};

export const TARGET_LABEL: Record<ReviewTarget, string> = {
  product: "product",
  business: "business",
  course: "course",
  service: "service",
  webinar: "webinar",
  consultant: "expert",
};
