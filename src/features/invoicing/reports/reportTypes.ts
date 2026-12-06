// Generic report shape: the page, the CSV/Excel exports, the print view and the API all render the same structure.
export type ColKind = "text" | "money" | "num" | "date" | "pct";
export type Col = { label: string; kind?: ColKind; align?: "left" | "right" };
export type Cell = string | number | null;
export type Section = { id: string; title: string; hint?: string; columns: Col[]; rows: Cell[][]; totals?: Cell[]; truncated?: boolean };
export type ReportId = "gstr1" | "gstr3b" | "sales" | "ledger" | "collection" | "liability";
export type ReportDoc = {
  id: ReportId;
  title: string;
  periodLabel: string;
  from: string;
  to: string;
  kpis: { label: string; value: number; kind: "money" | "num" }[];
  sections: Section[];
  notes: string[];
};
export const REPORTS: { id: ReportId; label: string; blurb: string }[] = [
  { id: "gstr1", label: "GST summary (GSTR-1)", blurb: "B2B, B2C, state-wise, HSN, rate-wise and credit notes" },
  { id: "gstr3b", label: "GSTR-3B totals", blurb: "Outward supplies and tax payable for the return" },
  { id: "liability", label: "Tax liability by month", blurb: "How much tax you collected, month by month" },
  { id: "sales", label: "Sales register", blurb: "Every bill in the period, ready for your CA" },
  { id: "collection", label: "Payment collection", blurb: "Money received, by method and by day" },
  { id: "ledger", label: "Customer ledger", blurb: "Bills, payments and balance for one customer" },
];
export const isReportId = (v: string): v is ReportId => REPORTS.some((r) => r.id === v);
