import type { ProductFilters } from "@/features/catalog/queries";

// URL ⇄ filter helpers for /shop and /shop/category/[slug]. Safe on server and client.

export type ShopParams = {
  q?: string;
  cat?: string;
  b2b?: string;
  deals?: string;
  sort?: string;
  min?: string;
  max?: string;
  page?: string;
};

export const SORTS = [
  { value: "ranked", label: "Recommended" },
  { value: "popular", label: "Most popular" },
  { value: "rating", label: "Top rated" },
  { value: "new", label: "Newest first" },
  { value: "discount", label: "Biggest discount" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
] as const;

export const PRICE_BANDS = [
  { label: "Under ₹1,000", min: undefined, max: 1000 },
  { label: "₹1,000 – ₹5,000", min: 1000, max: 5000 },
  { label: "₹5,000 – ₹20,000", min: 5000, max: 20000 },
  { label: "₹20,000 – ₹1 lakh", min: 20000, max: 100000 },
  { label: "Above ₹1 lakh", min: 100000, max: undefined },
] as const;

export const PAGE_SIZE = 30;

function num(v?: string) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function toFilters(p: ShopParams, fixed: Partial<ProductFilters> = {}): ProductFilters & { page: number } {
  const sort = SORTS.some((s) => s.value === p.sort) ? (p.sort as ProductFilters["sort"]) : undefined;
  const page = Math.max(1, Math.floor(num(p.page) ?? 1));
  return {
    search: p.q?.trim().slice(0, 80) || undefined,
    categoryId: num(p.cat),
    b2b: p.b2b === "1" || undefined,
    flag: p.deals === "1" ? "deals" : undefined,
    minPrice: num(p.min),
    maxPrice: num(p.max),
    sort,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    page,
    ...fixed,
  };
}

/** Builds a URL keeping current params, applying `patch` (undefined/"" removes a key) and resetting page. */
export function shopHref(base: string, current: ShopParams, patch: Partial<Record<keyof ShopParams, string | number | undefined>>): string {
  const next = new URLSearchParams();
  const merged: Record<string, string | number | undefined> = { ...current, page: undefined, ...patch };
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && v !== null) next.set(k, String(v));
  const s = next.toString();
  return s ? `${base}?${s}` : base;
}
