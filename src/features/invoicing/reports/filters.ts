// "All bills" filters: pure parsing/serialising (shared by the page, the API and the exports). Safe in client code.
import { z } from "zod";

export const STATUS_CHIPS = ["draft", "issued", "paid", "partial", "overdue", "cancelled", "returned"] as const;
export type BillStatus = (typeof STATUS_CHIPS)[number];
export const SORTS = ["date", "no", "customer", "amount", "due", "balance"] as const;
export type BillSort = (typeof SORTS)[number];

export type BillFilters = {
  q: string; // customer / invoice no / GSTIN / mobile
  gstin: string;
  product: string;
  status: "all" | BillStatus;
  pay: "" | "pending" | "partial" | "paid"; // legacy "payment status"
  ret: "" | "returned" | "kept"; // legacy "return status"
  docType: string; // '' = all
  fy: string; // "2026" = FY 2026-27
  year: string; // calendar year
  month: string; // 1-12
  week: string; // ISO week 1-53 (of `year`)
  from: string;
  to: string;
  min: string;
  max: string;
  customerId: string;
  trash: boolean;
  all: boolean; // staff: every owner
  sort: BillSort;
  dir: "asc" | "desc";
  page: number;
  size: number;
};

export const DEFAULT_FILTERS: BillFilters = {
  q: "", gstin: "", product: "", status: "all", pay: "", ret: "", docType: "", fy: "", year: "", month: "", week: "", from: "", to: "", min: "", max: "", customerId: "",
  trash: false, all: false, sort: "date", dir: "desc", page: 1, size: 25,
};

const str = (n: number) => z.string().trim().max(n).catch("");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch("");
const numStr = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).catch("");

const schema = z.object({
  q: str(80),
  gstin: str(15).transform((s) => s.toUpperCase()),
  product: str(80),
  status: z.enum(["all", ...STATUS_CHIPS]).catch("all"),
  pay: z.enum(["", "pending", "partial", "paid"]).catch(""),
  ret: z.enum(["", "returned", "kept"]).catch(""),
  docType: z.enum(["", "tax_invoice", "bill_of_supply", "receipt_voucher", "refund_voucher", "credit_note", "kacha"]).catch(""),
  fy: z.string().regex(/^\d{4}$/).catch(""),
  year: z.string().regex(/^\d{4}$/).catch(""),
  month: z.string().regex(/^(1[0-2]|[1-9])$/).catch(""),
  week: z.string().regex(/^([1-9]|[1-4]\d|5[0-3])$/).catch(""),
  from: date,
  to: date,
  min: numStr,
  max: numStr,
  customerId: z.string().regex(/^\d{1,10}$/).catch(""),
  trash: z.enum(["1", "0", ""]).catch("").transform((v) => v === "1"),
  all: z.enum(["1", "0", ""]).catch("").transform((v) => v === "1"),
  sort: z.enum(SORTS).catch("date"),
  dir: z.enum(["asc", "desc"]).catch("desc"),
  page: z.coerce.number().int().min(1).max(100000).catch(1),
  size: z.coerce.number().int().min(5).max(200).catch(25),
});

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;
const get = (r: Raw, k: string): string | undefined => {
  if (r instanceof URLSearchParams) return r.get(k) ?? undefined;
  const v = r[k];
  return Array.isArray(v) ? v[0] : v;
};

/** Parse Next `searchParams` or `URLSearchParams` into safe filters (bad values fall back to defaults). */
export function parseFilters(raw: Raw): BillFilters {
  const input: Record<string, string | undefined> = {};
  for (const k of Object.keys(DEFAULT_FILTERS)) input[k] = get(raw, k);
  return schema.parse(input) as unknown as BillFilters;
}

/** Filters → query string. Skips defaults. `withPaging=false` is used for saved presets and for chart/KPI keys. */
export function filtersToSearch(f: Partial<BillFilters>, opts: { withPaging?: boolean } = {}): string {
  const p = new URLSearchParams();
  const skip = new Set(opts.withPaging === false ? ["page", "size", "sort", "dir"] : []);
  for (const [k, v] of Object.entries(f)) {
    if (skip.has(k)) continue;
    const d = (DEFAULT_FILTERS as Record<string, unknown>)[k];
    if (v === undefined || v === d || v === "" || v === false) continue;
    p.set(k, v === true ? "1" : String(v));
  }
  return p.toString();
}

/** Number of "advanced" filters that are switched on (for the badge on the Filters button). */
export function activeFilterCount(f: BillFilters): number {
  return (["q", "gstin", "product", "pay", "ret", "docType", "fy", "year", "month", "week", "from", "to", "min", "max", "customerId"] as const).filter((k) => f[k] !== "").length + (f.status !== "all" ? 1 : 0);
}

/** "2026" → "FY 2026-27" */
export const fyLabel = (y: string) => (y ? `FY ${y}-${String((Number(y) + 1) % 100).padStart(2, "0")}` : "");
