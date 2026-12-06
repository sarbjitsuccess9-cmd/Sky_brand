// Public surface of the reviews module (import from here in other features).
export { RatingSummary, RatedBadge } from "./components/RatingSummary";
export { ReviewList } from "./components/ReviewList";
export { Stars, RatingChip } from "./components/Stars";
export { getSummary, getSummaries } from "./summary";
export type { Summary, TargetRef, ReviewTarget } from "./types";
