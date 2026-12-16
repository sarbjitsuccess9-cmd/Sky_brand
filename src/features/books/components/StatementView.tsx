import { cn } from "@/lib/utils";
import { fmtDate, inr, type BooksDoc, type Cell, type Col } from "../types";
import { PrintButton } from "./ClientBits";

const fmt = (v: Cell, c?: Col) => {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return c?.kind === "money" ? inr(v, 2) : c?.kind === "pct" ? `${v}%` : v.toLocaleString("en-IN");
  if (c?.kind === "date" && /^\d{4}-\d{2}-\d{2}/.test(v)) return fmtDate(v);
  return v;
};

/** A report document as tables. The wrapper id drives the print stylesheet, so "Save as PDF" prints only the statement. */
export function StatementView({ doc, disclaimer, actions }: { doc: BooksDoc; disclaimer?: string; actions?: React.ReactNode }) {
  return (
    <div>
      <style>{`@media print{body *{visibility:hidden!important}#books-print,#books-print *{visibility:visible!important}#books-print{position:absolute;left:0;top:0;width:100%;padding:0!important;border:0!important}.books-noprint{display:none!important}#books-print table{min-width:0!important;font-size:11px}}`}</style>
      <div className="books-noprint mb-3 flex flex-wrap items-center gap-2">{actions}<PrintButton /></div>
      <div id="books-print" className="rounded-2xl border border-line bg-white p-4 sm:p-6">
        <header className="mb-4 border-b border-line pb-3">
          {doc.entity && <p className="text-[12px] font-medium text-muted">{doc.entity}</p>}
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">{doc.title}</h2>
          <p className="text-[13px] text-muted">{doc.periodLabel}</p>
        </header>
        {doc.kpis.length > 0 && (
          <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {doc.kpis.map((k) => (
              <div key={k.label} className="rounded-xl bg-mist px-3 py-2">
                <dt className="text-[11.5px] text-muted">{k.label}</dt>
                <dd className={cn("font-display text-[17px] font-bold tabular-nums", k.kind === "money" && k.value < 0 && "text-sale")}>{k.kind === "money" ? inr(k.value, 2) : k.value.toLocaleString("en-IN")}</dd>
              </div>
            ))}
          </dl>
        )}
        {doc.sections.map((s) => (
          <section key={s.id} className="mb-5 last:mb-0">
            <h3 className="mb-1 text-[14px] font-semibold text-ink">{s.title}</h3>
            {s.hint && <p className="mb-2 text-[12px] text-muted">{s.hint}</p>}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[480px] text-[12.5px]">
                <thead className="bg-mist/60"><tr>{s.columns.map((c, i) => <th key={i} className={cn("whitespace-nowrap px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-faint", c.align === "right" || c.kind === "money" || c.kind === "num" ? "text-right" : "text-left")}>{c.label}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {s.rows.length === 0 && <tr><td className="px-3 py-4 text-center text-muted" colSpan={s.columns.length}>Nothing to show for this period.</td></tr>}
                  {s.rows.map((r, ri) => (
                    <tr key={ri}>{r.map((v, i) => <td key={i} className={cn("px-3 py-2", s.columns[i]?.align === "right" || s.columns[i]?.kind === "money" || s.columns[i]?.kind === "num" ? "text-right tabular-nums" : "")}>{fmt(v, s.columns[i])}</td>)}</tr>
                  ))}
                </tbody>
                {s.totals && <tfoot className="border-t border-ink/20 bg-mist/60 font-semibold"><tr>{s.totals.map((v, i) => <td key={i} className={cn("px-3 py-2", s.columns[i]?.align === "right" || s.columns[i]?.kind === "money" || s.columns[i]?.kind === "num" ? "text-right tabular-nums" : "")}>{fmt(v, s.columns[i])}</td>)}</tr></tfoot>}
              </table>
            </div>
            {s.truncated && <p className="mt-1 text-[12px] text-muted">Showing the first rows - export for the full list.</p>}
          </section>
        ))}
        {doc.notes.length > 0 && <ul className="mt-4 space-y-1 text-[12px] text-muted">{doc.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        {disclaimer && <p className="mt-4 border-t border-line pt-3 text-[11.5px] text-muted">{disclaimer}</p>}
      </div>
    </div>
  );
}
