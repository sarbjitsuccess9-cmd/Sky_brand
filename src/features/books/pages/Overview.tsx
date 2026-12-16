import Link from "next/link";
import { ArrowRight, BookOpen, CalendarClock, FileText, Landmark, Receipt, RefreshCw, Wallet } from "lucide-react";
import { LineSeriesChart } from "@/features/admin/components/Charts";
import { ActionForm, Empty, Money, Panel, SubmitButton, StatCard } from "../components/kit";
import { overview } from "../reports";
import { upcomingDeadlines, syncDeadlines } from "../filings";
import { lastSync, pendingPosts, syncBooks } from "../autopost";
import { setupState, billTotals } from "../queries";
import { syncNowAction } from "../actions";
import { currentFy, daysUntil, fmtDate, fyLabel, inr } from "../types";
import { listOrdersForBilling } from "@/features/invoicing/orders";
import type { Ctx } from "./ctx";

export async function Overview({ a, base, disclaimer }: Ctx) {
  try { await syncBooks(a.owner); } catch { /* the "post now" button shows errors */ }
  await syncDeadlines(a.owner, currentFy()).catch(() => 0);
  const [o, due, st, pend, bills, ls] = await Promise.all([overview(a.owner), upcomingDeadlines(a.owner, 6), setupState(a.owner), pendingPosts(a.owner), billTotals(a.owner), lastSync(a.owner)]);
  const unbilled = a.isStaff ? 0 : await listOrdersForBilling({ role: "entrepreneur", id: a.owner.id } as never, { billed: "unbilled", pageSize: 1 } as never).then((r) => r.total).catch(() => 0);
  const chart = o.months.map((m, i) => ({ m, i }));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={`Income · ${fyLabel(o.fy)}`} value={<Money v={o.income} dp={0} />} icon={<Wallet className="size-4" />} tone="ok" />
        <StatCard label="Expenses" value={<Money v={o.expense} dp={0} />} icon={<Receipt className="size-4" />} tone="warn" />
        <StatCard label={o.profit >= 0 ? "Profit so far" : "Loss so far"} value={<Money v={o.profit} dp={0} signed />} icon={<BookOpen className="size-4" />} tone={o.profit >= 0 ? "brand" : "sale"} href={`${base}/reports?r=pnl`} />
        <StatCard label="Cash & bank" value={<Money v={o.cash} dp={0} signed />} icon={<Landmark className="size-4" />} tone="dark" href={`${base}/banks`} />
        <StatCard label="Customers owe you" value={<Money v={o.receivable} dp={0} />} href={`${base}/parties?kind=customer`} />
        <StatCard label="You owe suppliers" value={<Money v={o.payable} dp={0} />} hint={bills.overdue > 0 ? `${inr(bills.overdue)} overdue` : `${bills.open} open bill(s)`} href={`${base}/bills`} />
        <StatCard label={o.gstDue >= 0 ? "GST payable" : "GST credit"} value={<Money v={Math.abs(o.gstDue)} dp={0} />} href={`${base}/gst`} />
        <StatCard label="TDS to deposit" value={<Money v={o.tdsDue} dp={0} />} href={`${base}/tds`} />
      </div>

      {(!st.hasOpening || pend > 0 || unbilled > 0 || !o.hasData) && (
        <Panel title="Getting your books ready">
          <ul className="space-y-2 text-[13.5px]">
            {!st.hasOpening && <li className="flex flex-wrap items-center justify-between gap-2"><span>Add what you already have - cash, bank, stock, dues - so reports start right.</span><Link href={`${base}/accounts?tab=opening`} className="inline-flex items-center gap-1 font-semibold text-brand">Opening balances <ArrowRight className="size-4" /></Link></li>}
            {pend > 0 && <li className="flex flex-wrap items-center justify-between gap-2"><span>{pend} issued bill(s) are waiting to be posted to your books.</span><ActionForm action={syncNowAction}><SubmitButton size="sm">Post now</SubmitButton></ActionForm></li>}
            {unbilled > 0 && <li className="flex flex-wrap items-center justify-between gap-2"><span>{unbilled} order(s) have no bill yet - make bills so GST is counted.</span><Link href="/engine/invoices/new" className="font-semibold text-brand">Create bills</Link></li>}
            {!o.hasData && st.entries === 0 && <li>Nothing posted yet. Add a sale or an expense from the Day book - or issue a bill and it appears here by itself.</li>}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title={`Income vs expenses · ${fyLabel(o.fy)}`} action={<Link href={`${base}/reports?r=pnl`} className="text-[12.5px] font-semibold text-brand">Profit &amp; loss</Link>}>
          {o.hasData ? <LineSeriesChart labels={o.months} series={[{ name: "Income", values: o.incomeSeries, color: "#12b76a" }, { name: "Expenses", values: o.expenseSeries, color: "#e5484d" }]} format={(v) => `₹${v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : Math.round(v)}`} /> : <Empty title="No numbers yet" body="Your chart fills in as soon as you record or issue your first sale." />}
          <span className="sr-only">{chart.length} months</span>
        </Panel>
        <Panel title="Coming up" action={<Link href={`${base}/calendar`} className="text-[12.5px] font-semibold text-brand">Returns calendar</Link>}>
          {due.length === 0 ? <p className="py-4 text-center text-[13px] text-muted">No due dates in the next weeks.</p> : (
            <ul className="divide-y divide-line">
              {due.map((d) => { const n = daysUntil(d.due_date); return (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span className="min-w-0"><span className="block truncate font-medium">{d.form_code} · {d.period_label}</span><span className="block text-[12px] text-muted">{fmtDate(d.due_date)}</span></span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${n < 0 ? "bg-sale/10 text-sale" : n <= 7 ? "bg-warn/10 text-warn" : "bg-mist text-muted"}`}>{n < 0 ? `${-n}d overdue` : n === 0 ? "today" : `${n}d`}</span>
                </li>
              ); })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { h: `${base}/entries?new=income`, t: "Record a sale or expense", i: <Receipt className="size-4" /> },
          { h: `${base}/filings`, t: "Income-tax & GST filings", i: <FileText className="size-4" /> },
          { h: `${base}/reports?r=bs`, t: "Balance sheet", i: <CalendarClock className="size-4" /> },
        ].map((x) => <Link key={x.h} href={x.h} className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-[14px] font-semibold hover:border-ink">{x.t}<span className="text-brand">{x.i}</span></Link>)}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted"><RefreshCw className="size-3.5" /> {ls.at ? `Last auto-post ${fmtDate(ls.at)}.` : "Auto-posting runs when you open this page."} Bills, payments and (for Sky) platform payments and payouts are posted for you. {disclaimer}</p>
    </div>
  );
}
