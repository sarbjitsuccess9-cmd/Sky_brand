// Client-safe shapes and constants for keyword management (no server imports). Docs: docs/modules/keywords-ads.md

export const KW_INTENTS = ["informational", "commercial", "transactional", "navigational"] as const;
export type KwIntent = (typeof KW_INTENTS)[number];
export const KW_STATUSES = ["idea", "target", "active", "paused", "retired"] as const;
export type KwStatus = (typeof KW_STATUSES)[number];
export const KW_STATUS_LABEL: Record<KwStatus, string> = { idea: "Idea", target: "Target", active: "Ranking work in progress", paused: "Paused", retired: "Retired" };
export const KW_SOURCES = ["manual", "import", "search_log", "seo"] as const;
export const TARGET_TYPES = ["page", "blog", "product", "category", "city", "store", "other"] as const;
export type TargetType = (typeof TARGET_TYPES)[number];
export const TARGET_HELP: Record<TargetType, string> = {
  page: "A site path, e.g. /start or /compare",
  blog: "Blog post slug, e.g. how-to-get-udyam",
  product: "Product id or its /shop/p/… link",
  category: "Category id or its /shop/category/… link",
  city: "State/city, e.g. maharashtra/pune",
  store: "Storefront slug, e.g. halo-decor",
  other: "Any full path starting with /",
};
export const ENGINES = ["google", "bing", "other"] as const;

export type KeywordRow = {
  id: number;
  term: string;
  language: string;
  intent: KwIntent;
  difficulty: number | null;
  priority: number;
  monthly_volume: number | null;
  status: KwStatus;
  cluster_id: number | null;
  cluster_name: string | null;
  notes: string | null;
  owner_staff_id: number | null;
  owner_name: string | null;
  source: string;
  updated_at: string;
  targets: number;
  primary_targets: number;
  last_pos: number | null;
  prev_pos: number | null;
  last_tracked: string | null;
};

export type TargetRow = { id: number; keyword_id: number; target_type: TargetType; target_ref: string; target_path: string; target_title: string | null; is_primary: number };
export type RankRow = { id: number; keyword_id: number; engine: string; tracked_on: string; position: number; url: string | null; source: string };

/** Lower-cases, trims and collapses spaces — the identity of a keyword. */
export function normTerm(s: string): string {
  return s.toLowerCase().replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
}
export const posLabel = (p: number | null | undefined) => (p === null || p === undefined ? "—" : p <= 0 ? "100+" : `#${p}`);

/** Shape of one row of the search-log miner (see queries.ts mineSearches). */
export type MinedLike = { q: string; searches: number; avg_results: number; zero: number; last_at: string; tracked: string | null; dismissed: boolean };
