// Shared contract of the finance books module (pure types + constants — safe in client and server code).
// Docs: docs/modules/finance.md
import type { Cell, Col, Section } from "@/features/invoicing/reports/reportTypes";
export type { Cell, Col, Section };

/** Owner of a set of books = (role, id). Sky Brand itself → ('admin', 0); an entrepreneur → ('entrepreneur', eb_vendor_list.id). */
export type OwnerRole = "admin" | "entrepreneur";
export type Owner = { role: OwnerRole; id: number };
export const ownerKey = (o: Owner) => `${o.role}:${o.id}`;
export const isAdminOwner = (o: Owner) => o.role === "admin";
/** Where this owner's books live. */
export const booksBase = (o: Owner | OwnerRole) => ((typeof o === "string" ? o : o.role) === "admin" ? "/admin/finance" : "/engine/books");

export const DISCLAIMER = "Estimate for planning only - verify with a CA before filing or paying tax.";

// ---------- money / dates ----------
export const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const num = (v: unknown, d = 0) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : d;
};
export const inr = (n: number, dp = 0) => `${n < 0 ? "-" : ""}₹${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayISO = () => iso(new Date());
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());
export const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtDate = (s: string | null | undefined) => {
  if (!s) return "";
  const d = new Date(`${String(s).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "" : `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const daysUntil = (s: string, from = todayISO()) => Math.round((new Date(`${s}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86_400_000);

// ---------- financial year (Indian: 1 Apr – 31 Mar; fy = start year, 2026 = FY 2026-27) ----------
export const fyOf = (date: string) => {
  const y = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 4 ? y : y - 1;
};
export const currentFy = () => fyOf(todayISO());
export const fyLabel = (fy: number) => `FY ${fy}-${String((fy + 1) % 100).padStart(2, "0")}`;
export const fyRange = (fy: number) => ({ from: `${fy}-04-01`, to: `${fy + 1}-03-31` });
export const ayLabel = (fy: number) => `AY ${fy + 1}-${String((fy + 2) % 100).padStart(2, "0")}`;
export const fyOptions = (n = 5) => Array.from({ length: n }, (_, i) => currentFy() - i);
/** Quarter of the FY for a date: Q1 Apr–Jun … Q4 Jan–Mar. */
export const quarterOf = (date: string) => {
  const m = Number(date.slice(5, 7));
  return `Q${Math.floor(((m + 8) % 12) / 3) + 1}`;
};

// ---------- accounts ----------
export type AcctType = "asset" | "liability" | "equity" | "income" | "expense";
export const ACCT_TYPES: AcctType[] = ["asset", "liability", "equity", "income", "expense"];
export const ACCT_TYPE_LABEL: Record<AcctType, string> = { asset: "Assets", liability: "Liabilities", equity: "Equity", income: "Income", expense: "Expenses" };
/** Normal balance side: assets and expenses grow with debits, the rest with credits. */
export const isDebitNormal = (t: AcctType) => t === "asset" || t === "expense";
export const SUBTYPE_LABEL: Record<string, string> = {
  cash: "Cash", bank: "Bank & wallets", receivable: "Receivables", inventory: "Inventory", current_asset: "Other current assets", gst_input: "GST input credit",
  tds_receivable: "TDS receivable", fixed_asset: "Fixed assets", accum_dep: "Accumulated depreciation",
  payable: "Payables", gst_output: "GST output", tds_payable: "TDS payable", current_liability: "Other current liabilities", long_term: "Loans (long term)",
  capital: "Capital", drawings: "Drawings", retained: "Retained earnings", opening: "Opening balance equity",
  sales: "Sales", service: "Services", sales_return: "Sales returns", other_income: "Other income", platform: "Platform income", round: "Round off",
  cogs: "Cost of goods", operating: "Operating expenses", finance: "Finance costs", depreciation: "Depreciation", tax: "Income tax",
};
export const CASH_SUBTYPES = ["cash", "bank"];

// ---------- day-book entries ----------
export type EntryKind = "income" | "expense" | "transfer" | "receipt" | "payment" | "capital" | "drawings";
export const ENTRY_KINDS: { id: EntryKind; label: string; hint: string }[] = [
  { id: "income", label: "Money in (sale / income)", hint: "A sale or other income, with GST." },
  { id: "expense", label: "Money out (expense)", hint: "Something you paid for, with GST credit if you can claim it." },
  { id: "receipt", label: "Customer paid you", hint: "Settles what a customer owes you." },
  { id: "payment", label: "You paid a supplier", hint: "Settles what you owe a supplier." },
  { id: "transfer", label: "Move money between accounts", hint: "Cash to bank, bank to bank." },
  { id: "capital", label: "Owner put money in", hint: "Capital you brought into the business." },
  { id: "drawings", label: "Owner took money out", hint: "Drawings for personal use." },
];
export const entryKindLabel = (k: string) => ENTRY_KINDS.find((e) => e.id === k)?.label ?? k;
export const GST_RATE_OPTIONS = [0, 0.25, 3, 5, 12, 18, 28, 40];

// ---------- returns ----------
export const RETURN_KINDS = [
  { id: "sale_return", label: "Sales return (customer sent goods back)" },
  { id: "credit_note", label: "Credit note issued to a customer" },
  { id: "refund", label: "Refund paid to a customer" },
  { id: "purchase_return", label: "Purchase return (you sent goods back)" },
  { id: "debit_note", label: "Debit note to a supplier" },
] as const;
export type ReturnKind = (typeof RETURN_KINDS)[number]["id"];
export const returnKindLabel = (k: string) => RETURN_KINDS.find((r) => r.id === k)?.label ?? k;

// ---------- filings ----------
export const FILING_KINDS: { id: string; label: string; checklist: string }[] = [
  { id: "itr", label: "Income-tax return (ITR)", checklist: "itr_business" },
  { id: "gstr1", label: "GSTR-1", checklist: "gst_return" },
  { id: "gstr3b", label: "GSTR-3B", checklist: "gst_return" },
  { id: "gstr9", label: "GSTR-9 annual", checklist: "gst_return" },
  { id: "tds", label: "TDS return", checklist: "tds_return" },
  { id: "advance_tax", label: "Advance tax", checklist: "advance_tax" },
  { id: "roc", label: "Company (ROC) filing", checklist: "roc_annual" },
  { id: "other", label: "Other filing", checklist: "other" },
];
export const filingKindLabel = (k: string) => FILING_KINDS.find((f) => f.id === k)?.label ?? k;
export const FILING_STATUSES = ["collecting", "preparing", "review", "ready", "filed", "verified", "closed", "on_hold"] as const;
export type FilingStatus = (typeof FILING_STATUSES)[number];
export const FILING_STATUS_LABEL: Record<string, string> = {
  collecting: "Collecting papers", preparing: "Preparing", review: "In review", ready: "Ready to file", filed: "Filed", verified: "E-verified", closed: "Processed / closed", on_hold: "On hold",
};
export const FILING_TONE: Record<string, "warn" | "brand" | "ok" | "muted" | "sale"> = { collecting: "warn", preparing: "brand", review: "brand", ready: "sale", filed: "ok", verified: "ok", closed: "muted", on_hold: "muted" };
export const FILING_STEPS: FilingStatus[] = ["collecting", "preparing", "review", "ready", "filed", "verified", "closed"];
export const isOpenFiling = (s: string) => !["verified", "closed"].includes(s);
export const ITR_FORMS = [
  { id: "ITR-1", label: "ITR-1 Sahaj (salary, one house, interest - up to 50 lakh)" },
  { id: "ITR-2", label: "ITR-2 (salary + capital gains / more than one house)" },
  { id: "ITR-3", label: "ITR-3 (business or profession, books maintained)" },
  { id: "ITR-4", label: "ITR-4 Sugam (presumptive 44AD / 44ADA / 44AE)" },
  { id: "ITR-5", label: "ITR-5 (firms, LLPs, AOP)" },
  { id: "ITR-6", label: "ITR-6 (companies)" },
  { id: "ITR-U", label: "ITR-U (updated return)" },
];
export const CLIENT_TYPES = [
  { id: "individual", label: "Individual" },
  { id: "huf", label: "HUF" },
  { id: "firm", label: "Firm / LLP" },
  { id: "company", label: "Company" },
  { id: "other", label: "Other" },
];
export const ENTITY_TYPES = [
  { id: "proprietor", label: "Sole proprietor" },
  { id: "individual", label: "Individual / professional" },
  { id: "partnership", label: "Partnership firm" },
  { id: "llp", label: "LLP" },
  { id: "company", label: "Private limited company" },
];
/** The ITR form most people with this profile need (a suggestion — always verify). */
export function suggestItrForm(entity: string, presumptive: string, hasBusiness: boolean): string {
  if (entity === "company") return "ITR-6";
  if (entity === "partnership" || entity === "llp") return "ITR-5";
  if (hasBusiness) return presumptive !== "none" ? "ITR-4" : "ITR-3";
  return "ITR-1";
}
export const checklistFor = (kind: string, form: string, presumptive: string, clientType: string) => {
  if (kind === "itr") {
    if (clientType === "company" || form === "ITR-6") return "itr_company";
    if (form === "ITR-1" || form === "ITR-2") return "itr_salaried";
    if (form === "ITR-4" || presumptive !== "none") return "itr_presumptive";
    return "itr_business";
  }
  return FILING_KINDS.find((f) => f.id === kind)?.checklist ?? "other";
};

export const DEADLINE_CATEGORY_LABEL: Record<string, string> = { gst: "GST", tds: "TDS", itr: "Income tax", advance_tax: "Advance tax", roc: "Company (ROC)", other: "Other" };

// ---------- report documents ----------
export type BooksDoc = {
  id: string;
  title: string;
  /** Business name + GSTIN line printed on top of statements. */
  entity?: string;
  periodLabel: string;
  from: string;
  to: string;
  kpis: { label: string; value: number; kind: "money" | "num" }[];
  sections: Section[];
  notes: string[];
};

export const REPORTS = [
  { id: "pnl", label: "Profit & loss", blurb: "Income, cost of goods, expenses and the profit you made" },
  { id: "bs", label: "Balance sheet", blurb: "What you own, what you owe and what is left for the owner" },
  { id: "cf", label: "Cash flow", blurb: "Where cash came from and where it went" },
  { id: "tb", label: "Trial balance", blurb: "Every account with debit and credit totals" },
  { id: "ledger", label: "Account ledger", blurb: "Every entry on one account, with a running balance" },
  { id: "daybook", label: "Day book", blurb: "Every journal entry in date order" },
  { id: "gst", label: "GST summary", blurb: "Tax collected, tax credit and what is payable" },
  { id: "parties", label: "Party balances", blurb: "Who owes you and who you owe" },
  { id: "aging", label: "Receivable & payable ageing", blurb: "Outstanding amounts by how old they are" },
] as const;
export type ReportId = (typeof REPORTS)[number]["id"];
export const isReportId = (v: string): v is ReportId => REPORTS.some((r) => r.id === v);
