import Link from "next/link";
import { Activity, IndianRupee, ShoppingCart, UserPlus, Users, Wallet } from "lucide-react";
import { PageHeader, Panel, StatCard } from "@/features/admin/components/AdminUI";
import { AreaBarChart, FunnelChart, HBarList, LineSeriesChart, StackedSeriesChart } from "@/features/admin/components/Charts";
import { requirePermission } from "@/features/admin/access";
import {
  activeSeries, byCategory, byState, byUserType, CHANNELS, cohorts, funnel, labelFor, ordersSeries, planSeries, RANGES, signupsSeries, totals, windowFor,
  type Channel, type RangeKey,
} from "@/features/users360/insights/queries";
import { formatCompact, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Trading insights" };

const delta = (cur: number, prev: number) => (prev === 0 ? (cur > 0 ? "new" : "—") : `${cur >= prev ? "▲" : "▼"} ${Math.abs(Math.round(((cur - prev) / prev) * 100))}%`);
const COHORT_TYPES = [{ key: "customer", label: "Shoppers" }, { key: "entrepreneur", label: "Entrepreneurs" }, { key: "network", label: "Network" }] as const;

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ range?: string; ch?: string; cohort?: string }> }) {
  await requirePermission("dashboard", "view");
  const sp = await searchParams;
  const range = (RANGES.some((r) => r.key === sp.range) ? sp.range : "30d") as RangeKey;
  const channel = (CHANNELS.some((c) => c.key === sp.ch) ? sp.ch : "all") as Channel;
  const cohortType = (COHORT_TYPES.some((c) => c.key === sp.cohort) ? sp.cohort : "customer") as (typeof COHORT_TYPES)[number]["key"];
  const w = windowFor(range);
  const [cur, prev, os, su, ac, pl, cat, st, ut, co, fn] = await Promise.all([
    totals(w.from, w.to, channel), totals(w.prevFrom, w.prevTo, channel), ordersSeries(w, channel), signupsSeries(w), activeSeries(w), planSeries(w),
    byCategory(w.from, w.to, channel), byState(w.from, w.to, channel), byUserType(w.from, w.to), cohorts(cohortType), funnel(w.from, w.to),
  ]);
  const href = (o: { range?: string; ch?: string; cohort?: string }) => {
    const q = new URLSearchParams({ range: o.range ?? range, ch: o.ch ?? channel, cohort: o.cohort ?? cohortType });
    return `/admin/insights?${q}`;
  };
  const labels = (keys: string[]) => keys.map((k) => labelFor(k, w.bucket));
  const chip = (on: boolean) => cn("shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition", on ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink");

  return (
    <div>
      <PageHeader eyebrow="Overview" title="Trading insights" description={`How the platform is doing — ${w.from} to ${w.to}, compared with the ${w.days} days before.`} />
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" aria-label="Date range">
          {RANGES.map((r) => <Link key={r.key} href={href({ range: r.key })} className={chip(r.key === range)}>{r.label}</Link>)}
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" aria-label="Order channel">
          {CHANNELS.map((c) => <Link key={c.key} href={href({ ch: c.key })} className={chip(c.key === channel)}>{c.label}</Link>)}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Orders" value={cur.orders.toLocaleString("en-IN")} hint={`${delta(cur.orders, prev.orders)} vs previous`} icon={<ShoppingCart className="size-4" />} />
        <StatCard label="GMV (not cancelled)" value={`₹${formatCompact(cur.gmv)}`} hint={`${delta(cur.gmv, prev.gmv)} vs previous`} icon={<IndianRupee className="size-4" />} tone="ok" />
        <StatCard label="Sign-ups" value={cur.signups.toLocaleString("en-IN")} hint={`${delta(cur.signups, prev.signups)} · all account types`} icon={<UserPlus className="size-4" />} tone="warn" />
        <StatCard label="Active members" value={cur.active.toLocaleString("en-IN")} hint={`${delta(cur.active, prev.active)} · visited or ordered`} icon={<Activity className="size-4" />} tone="dark" />
        <StatCard label="Plan revenue" value={formatINR(cur.planRevenue)} hint={`${delta(cur.planRevenue, prev.planRevenue)} · paid plans`} icon={<Wallet className="size-4" />} tone="sale" />
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Orders and GMV">
          <AreaBarChart points={os.keys.map((k, i) => ({ label: labelFor(k, w.bucket), line: os.gmv[i] ?? 0, bar: os.orders[i] ?? 0 }))} lineLabel="GMV" barLabel="Orders" />
        </Panel>
        <Panel title="Sign-ups by account type">
          <LineSeriesChart labels={labels(su.keys)} series={su.series.filter((s) => s.total > 0).map((s) => ({ name: `${s.label} (${s.total})`, values: s.values }))} />
          {su.series.every((s) => s.total === 0) && <p className="mt-2 text-center text-[13px] text-muted">No sign-ups in this range.</p>}
        </Panel>
        <Panel title="Active members and visits">
          <LineSeriesChart labels={labels(ac.keys)} series={[{ name: "Active members (visited or ordered)", values: ac.members, color: "#12b76a" }, { name: "Tracked visits", values: ac.visits, color: "#1463ff" }]} />
          <p className="mt-2 text-[12px] text-muted">Visits and member activity come from the visit tracker (sky_sessions) and orders. Visitors who block tracking are not counted.</p>
        </Panel>
        <Panel title="Plans: revenue and activations" action={<span className="text-[12px] text-muted">Plan MRR ≈ {formatINR(pl.mrr)} from {pl.paidPlans} paid plan{pl.paidPlans === 1 ? "" : "s"}</span>}>
          {pl.activations.length ? <StackedSeriesChart labels={labels(pl.keys)} series={pl.activations} /> : <p className="py-6 text-center text-[13px] text-muted">No plan activations in this range.</p>}
          <p className="mt-2 text-[12px] text-muted">Paid plan revenue in range: <b className="text-ink">{formatINR(cur.planRevenue)}</b>. MRR is the monthly list price of every active, non-trial plan.</p>
        </Panel>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel title="By category (GMV)"><HBarList items={cat.map((c) => ({ label: c.label, value: Number(c.v), sub: `${c.n} orders` }))} format={(v) => `₹${formatCompact(v)}`} /></Panel>
        <Panel title="By state (from delivery PIN)"><HBarList color="#7c5cff" items={st.map((c) => ({ label: c.label, value: c.v, sub: `${c.n} orders` }))} format={(v) => `₹${formatCompact(v)}`} /></Panel>
        <Panel title="By buyer type"><HBarList color="#12b76a" items={ut.map((c) => ({ label: c.label, value: Number(c.v ?? 0), sub: `${c.n} orders` }))} format={(v) => `₹${formatCompact(v)}`} /></Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Funnel: visit → sign-up → plan → first order">
          <FunnelChart steps={[
            { label: "Visits tracked", value: fn.visits, hint: fn.visits < fn.signups ? "Fewer tracked visits than sign-ups — tracking started recently or visitors block it." : undefined },
            { label: "Signed up", value: fn.signups, hint: "Every account type created in this range." },
            { label: "Went beyond the free trial (entrepreneurs)", value: fn.planned },
            { label: "Placed a first order (shoppers and network)", value: fn.ordered },
          ]} />
        </Panel>
        <Panel title="Cohort retention (last 6 months)" action={
          <div className="flex gap-1">{COHORT_TYPES.map((c) => <Link key={c.key} href={href({ cohort: c.key })} className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-semibold", c.key === cohortType ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}>{c.label}</Link>)}</div>
        } bodyClass="p-0">
          {co.length === 0 ? (
            <p className="p-4 text-[13px] text-muted">No sign-ups in the last six months.</p>
          ) : (
            <div className="overflow-x-auto p-4">
              <table className="w-full min-w-[420px] text-center text-[12px]">
                <thead><tr className="text-faint"><th className="py-1 text-left font-semibold">Joined</th><th className="font-semibold">Size</th>{[0, 1, 2, 3, 4, 5].map((k) => <th key={k} className="font-semibold">{k === 0 ? "Month 0" : `+${k}`}</th>)}</tr></thead>
                <tbody>
                  {co.map((r) => (
                    <tr key={r.month}>
                      <td className="py-1 text-left font-medium text-ink">{r.month}</td><td className="tabular-nums text-muted">{r.size}</td>
                      {r.cells.map((c, i) => (
                        <td key={i} className="p-0.5">
                          {c === null ? <span className="block rounded-md py-1.5 text-faint">·</span> : <span className="block rounded-md py-1.5 font-semibold tabular-nums" style={{ background: `rgba(20,99,255,${Math.min(0.9, c / 100 * 0.85 + (c ? 0.08 : 0))})`, color: c > 45 ? "#fff" : "#05070d" }}>{c}%</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-left text-[12px] text-muted">Share of each month&apos;s sign-ups who visited or ordered in that month. “Month 0” is the sign-up month itself.</p>
            </div>
          )}
        </Panel>
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-[12px] text-muted"><Users className="size-3.5" /> Numbers come straight from live orders, sign-ups, payments and visit tracking. Cancelled and returned orders are left out of GMV.</p>
    </div>
  );
}
