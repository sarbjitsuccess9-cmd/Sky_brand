"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Download, FileSpreadsheet, Printer, Repeat, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDate } from "../../money";
import { REPORTS, type Cell, type Col, type ReportDoc, type ReportId, type Section } from "../reportTypes";
import { CountUp, fieldCls, inr, labelCls } from "./primitives";

const fmt = (v: Cell, c?: Col) => {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return c?.kind === "num" ? v.toLocaleString("en-IN") : c?.kind === "pct" ? `${v}%` : inr(v, 2);
  if (c?.kind === "date" && /^\d{4}-\d{2}-\d{2}/.test(v)) return fmtDate(v);
  return v;
};

function SectionTable({ s, index }: { s: Section; index: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + index * 0.06, duration: 0.4 }} className="break-inside-avoid rounded-2xl border border-line bg-white print:rounded-none print:border-0">
      <header className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="font-display text-[15px] font-bold tracking-tight">{s.title}</h2>
        {s.hint && <p className="text-[11.5px] text-faint">{s.hint}</p>}
      </header>
      {s.rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-faint">Nothing in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-mist/60 text-[11px] uppercase tracking-wider text-faint">
                {s.columns.map((c, i) => <th key={i} className={cn("whitespace-nowrap px-3 py-2 font-semibold", c.align === "right" ? "text-right" : "text-left")}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r, ri) => (
                <tr key={ri} className="border-t border-line/70 hover:bg-brand-50/30">
                  {r.map((v, ci) => <td key={ci} className={cn("whitespace-nowrap px-3 py-2", s.columns[ci]?.align === "right" && "text-right tabular-nums", typeof v === "number" && v < 0 && "text-sale")}>{fmt(v, s.columns[ci])}</td>)}
                </tr>
              ))}
            </tbody>
            {s.totals && (
              <tfoot>
                <tr className="border-t-2 border-line bg-mist/60 font-bold">
                  {s.totals.map((v, ci) => <td key={ci} className={cn("whitespace-nowrap px-3 py-2.5", s.columns[ci]?.align === "right" && "text-right tabular-nums")}>{fmt(v, s.columns[ci])}</td>)}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {s.truncated && <p className="border-t border-line px-4 py-2 text-[12px] text-warn">Showing the first rows only — narrow the period to see the rest.</p>}
    </motion.section>
  );
}

export function ReportsView({ doc, apiQuery, customers, customer, base }: { doc: ReportDoc; apiQuery: string; customers: { name: string; balance: number }[]; customer: string; base: string }) {
  const href = (fmtId: "csv" | "xls") => `/api/invoicing/reports?${apiQuery}&format=${fmtId}`;
  const cur = new Date().getFullYear();
  const fyNow = new Date().getMonth() >= 3 ? cur : cur - 1;
  return (
    <div id="inv-print">
      <style>{`@media print { body * { visibility: hidden !important; } #inv-print, #inv-print * { visibility: visible !important; } #inv-print { position: absolute; left: 0; top: 0; width: 100%; padding: 12px; } .no-print { display: none !important; } }`}</style>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow no-print mb-1.5 text-brand">Run · Invoices · Reports</p>
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{doc.title || "Reports"}</h1>
          <p className="mt-1 text-[14px] text-muted">{doc.periodLabel} · {fmtDate(doc.from)} to {fmtDate(doc.to)}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <Link href={`${base}/reports/recurring`} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold transition hover:border-brand hover:text-brand"><Repeat className="size-4" /> Recurring</Link>
          <button onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold transition hover:border-brand hover:text-brand"><Printer className="size-4" /> Print</button>
          {doc.sections.length > 0 && (
            <>
              <a href={href("csv")} className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold transition hover:border-brand hover:text-brand"><Download className="size-4" /> CSV</a>
              <a href={href("xls")} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-[13px] font-semibold text-white transition hover:bg-brand-600"><FileSpreadsheet className="size-4" /> Excel</a>
            </>
          )}
        </div>
      </div>

      {/* report picker */}
      <nav className="no-print -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" aria-label="Reports">
        {REPORTS.map((r) => (
          <Link key={r.id} href={`${base}/reports?r=${r.id}${apiQuery.replace(/^report=[^&]*&?/, "&")}`.replace("?r=" + r.id + "&&", "?r=" + r.id + "&")} title={r.blurb} scroll={false}
            className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", doc.id === r.id ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
            {r.label}
          </Link>
        ))}
      </nav>

      {/* period */}
      <form method="get" action={`${base}/reports`} className="no-print mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-3.5">
        <input type="hidden" name="r" value={doc.id} />
        <div><label className={labelCls}>Financial year</label>
          <select name="fy" defaultValue={new URLSearchParams(apiQuery).get("fy") ?? String(fyNow)} className={cn(fieldCls, "w-40")}>
            {[0, 1, 2, 3].map((i) => <option key={i} value={fyNow - i}>FY {fyNow - i}-{String((fyNow - i + 1) % 100).padStart(2, "0")}</option>)}
          </select>
        </div>
        <div><label className={labelCls}>Quarter</label>
          <select name="quarter" defaultValue={new URLSearchParams(apiQuery).get("quarter") ?? ""} className={cn(fieldCls, "w-36")}><option value="">Whole year</option><option value="1">Q1 Apr–Jun</option><option value="2">Q2 Jul–Sep</option><option value="3">Q3 Oct–Dec</option><option value="4">Q4 Jan–Mar</option></select>
        </div>
        <div><label className={labelCls}>Month</label><input type="month" name="month" defaultValue={new URLSearchParams(apiQuery).get("month") ?? ""} className={cn(fieldCls, "w-40")} /></div>
        <div><label className={labelCls}>From</label><input type="date" name="from" defaultValue={new URLSearchParams(apiQuery).get("from") ?? ""} className={cn(fieldCls, "w-40")} /></div>
        <div><label className={labelCls}>To</label><input type="date" name="to" defaultValue={new URLSearchParams(apiQuery).get("to") ?? ""} className={cn(fieldCls, "w-40")} /></div>
        {doc.id === "ledger" && (
          <div className="min-w-[220px] flex-1"><label className={labelCls}>Customer</label>
            <select name="customer" defaultValue={customer} className={fieldCls}><option value="">Choose a customer…</option>{customers.map((c) => <option key={c.name} value={c.name}>{c.name}{c.balance > 0 ? ` · owes ${inr(c.balance)}` : ""}</option>)}</select>
          </div>
        )}
        <button className="h-10 rounded-xl bg-brand px-5 text-[13px] font-semibold text-white transition hover:bg-brand-600">Show report</button>
        <p className="basis-full text-[11.5px] text-faint">A custom From–To range or a month overrides the financial year and quarter.</p>
      </form>

      {doc.kpis.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {doc.kpis.map((k, i) => (
            <motion.div key={k.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-line bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{k.label}</p>
              <p className="mt-1.5 font-display text-2xl font-bold tracking-tight"><CountUp value={k.value} money={k.kind === "money"} /></p>
            </motion.div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {doc.sections.map((s, i) => <SectionTable key={s.id} s={s} index={i} />)}
      </div>

      {doc.notes.length > 0 && (
        <ul className="mt-5 space-y-1.5 rounded-2xl bg-mist p-4 text-[12.5px] text-muted">
          {doc.notes.map((n, i) => <li key={i} className="flex gap-2"><AlertCircle className="mt-0.5 size-3.5 shrink-0 text-faint" />{n}</li>)}
        </ul>
      )}
    </div>
  );
}
export type { ReportId };
