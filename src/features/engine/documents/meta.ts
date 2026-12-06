import type { Filing } from "./queries";

/* Pure helpers (safe in client + server): how each document looks and how long it stays valid. */

export type DocMeta = { color: string; years: number | null; need: string; icon: string };

export const DOC_META: Record<string, DocMeta> = {
  GST: { color: "#1463ff", years: null, icon: "receipt", need: "Selling across states, or above the GST limit" },
  UDYAM: { color: "#12b76a", years: null, icon: "factory", need: "Free MSME badge: cheaper loans and subsidies" },
  TM: { color: "#8b5cf6", years: 10, icon: "stamp", need: "Own your brand name and logo" },
  IEC: { color: "#0ea5e9", years: null, icon: "globe", need: "Importing or exporting goods" },
  FSSAI: { color: "#f59e0b", years: 1, icon: "utensils", need: "Any food or drink business" },
  SHOP: { color: "#ec4899", years: 1, icon: "store", need: "A physical shop, office or warehouse" },
  PVTLTD: { color: "#334155", years: null, icon: "building", need: "Raising money or hiring a team" },
  LLP: { color: "#14b8a6", years: null, icon: "handshake", need: "Partners sharing a business safely" },
  DRUG: { color: "#ef4444", years: 5, icon: "pill", need: "A pharmacy or medical store" },
  DPIIT: { color: "#f97316", years: null, icon: "rocket", need: "Startup tax holiday and faster IP filing" },
};
export const metaFor = (code: string): DocMeta => DOC_META[code] ?? { color: "#1463ff", years: null, icon: "file", need: "Keeps your business in good standing" };

export type DocStatus = "none" | "review" | "verified" | "expiring" | "rejected" | "uploaded";

export const STATUS_UI: Record<DocStatus, { label: string; cls: string; dot: string }> = {
  none: { label: "Not started", cls: "bg-mist text-muted ring-line", dot: "bg-faint" },
  uploaded: { label: "Uploaded", cls: "bg-brand-50 text-brand-700 ring-brand/20", dot: "bg-brand" },
  review: { label: "In review", cls: "bg-warn/10 text-warn ring-warn/25", dot: "bg-warn" },
  verified: { label: "Verified", cls: "bg-ok/10 text-ok ring-ok/20", dot: "bg-ok" },
  expiring: { label: "Expiring", cls: "bg-sale/10 text-sale ring-sale/25", dot: "bg-sale" },
  rejected: { label: "Needs a fix", cls: "bg-sale/10 text-sale ring-sale/25", dot: "bg-sale" },
};

export function dueDate(code: string, f: Pick<Filing, "approved_at" | "submitted_at">): Date | null {
  const y = metaFor(code).years;
  if (!y) return null;
  const d = new Date(f.approved_at ?? f.submitted_at);
  if (Number.isNaN(d.getTime())) return null;
  d.setFullYear(d.getFullYear() + y);
  return d;
}

/** Latest filing of a type decides its tile status. */
export function docStatus(code: string, filings: Filing[]): { status: DocStatus; filing: Filing | null; daysLeft: number | null } {
  const mine = filings.filter((f) => f.code === code); // already newest first
  const live = mine.find((f) => f.status !== "rejected");
  const f = live ?? mine[0] ?? null;
  if (!f) return { status: "none", filing: null, daysLeft: null };
  if (f.status === "rejected") return { status: "rejected", filing: f, daysLeft: null };
  if (f.status === "pending") return { status: "review", filing: f, daysLeft: null };
  const due = dueDate(code, f);
  if (due) {
    const daysLeft = Math.ceil((due.getTime() - Date.now()) / 86_400_000);
    if (daysLeft <= 60) return { status: "expiring", filing: f, daysLeft };
    return { status: "verified", filing: f, daysLeft };
  }
  return { status: "verified", filing: f, daysLeft: null };
}
