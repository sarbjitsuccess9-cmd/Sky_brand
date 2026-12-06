// Visibility & ranking — shared types and constants. Pure (safe in client and server code).
import type { PlanTier } from "@/features/home/planRank";

export type Kind = "product" | "service" | "course" | "webinar";
export const KINDS: { value: Kind; label: string }[] = [
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
  { value: "course", label: "Courses" },
  { value: "webinar", label: "Webinars" },
];

export type HighlightLabel = "Sponsored" | "Featured" | "Sky Brand";
export const LABELS: HighlightLabel[] = ["Sponsored", "Featured", "Sky Brand"];

export type TargetType = "brand" | "product" | "course" | "service" | "webinar" | "category" | "page";
export const TARGET_TYPES: TargetType[] = ["brand", "product", "course", "service", "webinar", "category", "page"];
export type Scope = "global" | "category" | "state" | "city" | "country" | "page-slot";
export const SCOPES: Scope[] = ["global", "category", "state", "city", "country", "page-slot"];
export type Source = "admin" | "plan" | "ad_campaign" | "auto";
export type BrandRole = "entrepreneur" | "vendor" | "retailer" | "sky";

export const SLOTS: { value: string; label: string }[] = [
  { value: "home_hero", label: "Home — top row" },
  { value: "home_rail", label: "Home — featured rail" },
  { value: "category_top", label: "Category — top" },
  { value: "search_top", label: "Search — top" },
  { value: "product_related", label: "Product page — related" },
  { value: "course_rail", label: "Courses — featured" },
  { value: "webinar_rail", label: "Webinars — featured" },
];
export const slotLabel = (v: string) => (v ? SLOTS.find((s) => s.value === v)?.label ?? v : "Every slot");

export type TierKey = "promoted" | "viewed" | "sellers" | "new";
export const TIER_META: Record<TierKey, { title: string; blurb: string }> = {
  promoted: { title: "Featured & sponsored", blurb: "Highlighted by Sky Brand and the businesses behind them." },
  viewed: { title: "Most viewed & most used", blurb: "What people look at and come back to." },
  sellers: { title: "Top sellers", blurb: "The ones customers are buying right now." },
  new: { title: "New sellers", blurb: "Fresh brands and listings worth a first look." },
};

export type Highlight = {
  id: number;
  target_type: TargetType;
  target_role: string;
  target_id: number;
  scope: Scope;
  scope_value: string;
  slot: string;
  weight: number;
  label: HighlightLabel;
  note: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: number;
  created_by: number | null;
  source: Source;
  owner_role: string | null;
  owner_id: number | null;
  promotion_id: number | null;
  created_at: string;
};

export type RankSettings = {
  tierOrder: TierKey[];
  tierCounts: Record<TierKey, number>;
  weights: { highlight: number; sky: number; views: number; sales: number; uses: number; rating: number; fresh: number; rotate: number };
  planPoints: Record<PlanTier, number>;
  skyBoostOn: boolean;
  skyBoost: number;
  skyMaxPromoted: number;
  promotedPerPage: number;
  maxPerBrand: number;
  newDays: number;
  planFeatureMin: PlanTier | "";
  planFreeDays: Record<PlanTier, number>;
  scopeMultipliers: Record<string, number>;
  bayesMean: number;
  bayesWeight: number;
  reviewAutoPublish: boolean;
  reviewDailyLimit: number;
  profanity: string[];
};

/** Where a listing is being built. Highlights only count when their scope/slot fit this. */
export type RankContext = {
  slot?: string | string[];
  categoryId?: number | null;
  state?: string | null;
  city?: string | null;
  country?: string | null;
  now?: Date;
};

/** One candidate for ranking, whatever its kind. */
export type RankItem = {
  kind: Kind;
  id: number;
  brandRole: BrandRole;
  brandId: number;
  brandName: string;
  isSky: boolean;
  planRank: number; // 0..6 (see planRank.ts)
  views: number; // recent views blend
  sales: number; // recent sales
  uses: number; // enrolments / bookings / RSVPs / lifetime sales
  rating: number | null; // Bayesian
  ratingCount: number;
  createdAt: string | null;
  brandCreatedAt: string | null;
  categoryId: number | null;
};

export type TierItem = { item: RankItem; label: HighlightLabel | null; highlightId: number | null; source: "highlight" | "sky" | "plan" | null };
export type TierSection = { key: TierKey; title: string; blurb: string; items: TierItem[] };

/** Card data for non-product kinds (products use ProductCardData). */
export type RankCardData = {
  kind: Exclude<Kind, "product">;
  id: number;
  title: string;
  subtitle: string;
  image: string;
  href: string;
  priceLabel: string | null;
  rating: number | null;
  ratingCount: number;
};

/** One resolved entry of a tiered section (product → ProductCardData, everything else → RankCardData). */
export type ListedItem = {
  kind: Kind;
  id: number;
  label: HighlightLabel | null;
  highlightId: number | null;
  source: "highlight" | "sky" | "plan" | null;
  product?: import("@/features/catalog/queries").ProductCardData;
  card?: RankCardData;
};
export type ListedSection = { key: TierKey; title: string; blurb: string; items: ListedItem[] };
