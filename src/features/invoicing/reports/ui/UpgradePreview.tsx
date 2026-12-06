import Link from "next/link";
import { BarChart3, Lock, Receipt, Sparkles } from "lucide-react";

/** Shown to plans below Ignite: a blurred taste of the dashboard + one clear way up. Never contains real data. */
export function UpgradePreview({ what = "All bills & reports" }: { what?: string }) {
  const demo = [["Invoices", "128"], ["Revenue", "₹14,82,400"], ["GST collected", "₹2,26,100"], ["Paid", "₹12,10,000"], ["Pending", "₹2,72,400"], ["Overdue", "₹48,200"]];
  return (
    <div className="relative overflow-hidden rounded-3xl border border-line bg-white p-5 sm:p-8">
      <div aria-hidden className="pointer-events-none select-none blur-[5px]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {demo.map(([l, v]) => <div key={l} className="rounded-2xl border border-line p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-faint">{l}</p><p className="mt-2 font-display text-2xl font-bold">{v}</p></div>)}
        </div>
        <div className="mt-4 flex h-44 items-end gap-2 rounded-2xl border border-line p-4">
          {[40, 62, 48, 80, 66, 90, 74, 100, 84, 70, 92, 78].map((h, i) => <div key={i} className="flex-1 rounded-t-lg bg-brand/70" style={{ height: `${h}%` }} />)}
        </div>
        <div className="mt-4 space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-10 rounded-xl bg-mist" />)}</div>
      </div>
      <div className="absolute inset-0 grid place-items-center bg-white/55 p-4 backdrop-blur-[2px]">
        <div className="max-w-md rounded-3xl border border-line bg-white p-6 text-center shadow-lift">
          <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand"><Lock className="size-5" /></span>
          <h2 className="font-display text-xl font-bold">{what} comes with Ignite</h2>
          <p className="mt-2 text-[14px] text-muted">See every bill, who owes you, GST totals ready for your CA, and repeat bills that send themselves.</p>
          <ul className="mt-4 space-y-1.5 text-left text-[13px] text-ink/80">
            <li className="flex items-center gap-2"><Receipt className="size-4 text-brand" /> Filters, saved views, bulk actions</li>
            <li className="flex items-center gap-2"><BarChart3 className="size-4 text-brand" /> GSTR-1 and GSTR-3B summaries, CSV and Excel</li>
            <li className="flex items-center gap-2"><Sparkles className="size-4 text-brand" /> Reminders, ageing and recurring bills</li>
          </ul>
          <Link href="/engine/billing" className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-brand px-6 text-[14px] font-semibold text-white transition hover:bg-brand-600">Upgrade to Ignite</Link>
        </div>
      </div>
    </div>
  );
}
