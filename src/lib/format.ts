// Small display helpers, safe on server and client.

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** product_list stores prices as VARCHAR — this turns "1,999" / "1999.00" / 1999 into a number. */
export function toNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const n = Number(v.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function formatINR(v: unknown): string {
  return inr.format(toNumber(v));
}

export function formatCompact(v: unknown): string {
  return compact.format(toNumber(v));
}

export function discountPercent(price: unknown, regular: unknown): number {
  const p = toNumber(price);
  const r = toNumber(regular);
  if (!r || r <= p) return 0;
  return Math.round(((r - p) / r) * 100);
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** "/shop/p/12-walnut-desk-lamp" ↔ id 12 */
export function idSlug(id: number, name: string) {
  return `${id}-${slugify(name)}`;
}
export function parseIdSlug(param: string): number {
  const n = Number.parseInt(String(param).split("-")[0], 10);
  return Number.isFinite(n) ? n : 0;
}

export function formatDate(v: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v.replace(" ", "T")) : v;
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN", opts);
}

export function timeAgo(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = typeof v === "string" ? new Date(v.replace(" ", "T")) : v;
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(d);
}

/**
 * subscription_plans.plan_features as a list of strings, whatever the PHP app stored:
 * a JSON array, a JSON object ({features:[...]} or {key: label}), or comma / new-line separated text.
 */
export function parseFeatures(raw: unknown): string[] {
  const clean = (xs: unknown[]) => xs.map((x) => String(x ?? "").trim()).filter(Boolean);
  if (Array.isArray(raw)) return clean(raw);
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.features)) return clean(o.features);
    return clean(Object.entries(o).map(([k, v]) => (typeof v === "string" ? v : v === true || v === 1 ? k : `${k}: ${String(v)}`)));
  }
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "string") return parseFeatures(parsed);
    return parseFeatures(parsed.includes("\n") || parsed.includes(",") ? parsed : [parsed]);
  } catch {
    return clean(raw.split(/\r?\n|,|\|/));
  }
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
