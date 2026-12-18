import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Info } from "lucide-react";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { refreshIfStale } from "@/features/market/aggregate";
import { marketOn, panelForRole } from "@/features/market/access";
import { marketSnapshot } from "@/features/market/queries";
import { arrow, DISCLAIMER, DOWN, fmtLevel, fmtPct, fmtStamp, METRIC_LABEL, METRICS, UP } from "@/features/market/shared";
import { MarketChart } from "@/features/market/components/MarketChart";
import { Heatmap } from "@/features/market/components/Heatmap";
import { Ticker } from "@/features/market/components/Ticker";
import { Movers } from "@/features/market/components/Movers";
import { AutoRefresh } from "@/features/market/components/AutoRefresh";

export const metadata: Metadata = buildMetadata({
  title: "Sky market: a live activity index for Sky Brand",
  description: "A live picture of how busy Sky Brand is: orders, sales, sign-ups and searches by category and state. An activity index, not a financial product or investment advice.",
  path: "/market", kicker: "Market",
});
export const dynamic = "force-dynamic";

export default async function MarketPage() {
  const session = await getSession();
  const staff = session?.role === "admin";
  const on = staff ? await flag("market_chart") : await marketOn(panelForRole(session?.role));
  if (!on) {
    // Signed-out visitors with only the public switch off are asked to sign in; every other "off" is a plain not-found.
    if (!session && (await flag("market_chart")) && !(await flag("market_chart_public", true))) redirect("/login?next=%2Fmarket");
    notFound();
  }
  try { after(() => refreshIfStale()); } catch { /* ignore */ }
  const s = await marketSnapshot();
  const idx = s.index;
  const tone = (v: number) => (v > 0.05 ? UP : v < -0.05 ? DOWN : undefined);

  return (
    <div className="wrap pb-20 pt-8 sm:pt-12">
      <AutoRefresh seconds={s.cfg.clientRefreshSec} />
      <p className="eyebrow">Sky market</p>
      <h1 className="mt-2 max-w-3xl font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">How busy is Sky Brand <span className="font-serif font-normal italic text-gradient">right now?</span></h1>
      <p className="mt-3 max-w-2xl text-[15px] text-muted">One number for the platform&rsquo;s pulse, and a map of which categories and states are warming up or cooling down. It follows what real people do here — orders, sales, new sign-ups and searches.</p>
      <p role="note" className="mt-4 flex max-w-3xl items-start gap-2 rounded-2xl border border-line bg-mist px-4 py-3 text-[13px] font-medium text-ink"><Info className="mt-0.5 size-4 shrink-0 text-brand" /> {DISCLAIMER}</p>

      <div className="mt-6">
        <Ticker items={s.ticker} />
      </div>

      <section className="mt-6 rounded-3xl border border-line bg-white p-4 shadow-card sm:p-6" aria-label="Sky Brand activity index chart">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">Sky Brand activity index</p>
            {idx ? (
              <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
                <span className="font-display text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">{fmtLevel(idx.value)}</span>
                <span className="text-[16px] font-semibold tabular-nums" style={{ color: tone(idx.chg24) }}>{arrow(idx.chg24)} {fmtPct(idx.chg24)} <span className="text-[13px] font-normal text-muted">24 h</span></span>
              </p>
            ) : <p className="mt-1 text-muted">Waiting for the first hourly refresh.</p>}
            {s.at && <p className="text-[12px] text-muted">Updated {fmtStamp(s.at)} · 100 = Sky Brand&rsquo;s usual level</p>}
          </div>
          {idx && (
            <dl className="grid grid-cols-3 gap-x-6 text-[13px]">
              <div><dt className="text-faint">7 days</dt><dd className="font-semibold tabular-nums" style={{ color: tone(idx.chg7) }}>{arrow(idx.chg7)} {fmtPct(idx.chg7)}</dd></div>
              <div><dt className="text-faint">30-day high</dt><dd className="font-semibold tabular-nums">{fmtLevel(idx.hi30)}</dd></div>
              <div><dt className="text-faint">30-day low</dt><dd className="font-semibold tabular-nums">{fmtLevel(idx.lo30)}</dd></div>
            </dl>
          )}
        </div>
        <MarketChart points={s.points} seedUntil={s.seedUntil} />
        {s.seedUntil && <p className="mt-3 text-[12px] text-muted">The shaded part is illustrative starter history shown until Sky Brand has enough real activity of its own.</p>}
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]" aria-label="Sector heat map">
        <div className="rounded-3xl border border-line bg-white p-4 shadow-card sm:p-6">
          <h2 className="font-display text-xl font-bold tracking-tight">Where it is warm and where it is cool</h2>
          <p className="mb-4 mt-1 text-[13px] text-muted">Categories, states and member types, sized by how much of Sky Brand&rsquo;s activity they carry.</p>
          <Heatmap tiles={s.tiles} />
        </div>
        <div className="rounded-3xl border border-line bg-white p-4 shadow-card sm:p-6 lg:self-start">
          <h2 className="mb-3 font-display text-xl font-bold tracking-tight">Movers today</h2>
          <div className="[&>div]:grid-cols-1"><Movers tiles={s.tiles} /></div>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6" aria-label="How the index works">
        <h2 className="font-display text-xl font-bold tracking-tight">How the index is made</h2>
        <p className="mt-2 max-w-3xl text-[14px] text-muted">
          Every hour Sky Brand adds up what happened on the platform over the last {s.cfg.windowHours} hours and compares it with its own usual level (that usual level is 100). Above 100 means busier than usual, below 100 quieter. The line is smoothed and speed-limited so a single big order does not make it jump, and Sky Brand&rsquo;s team may editorially adjust how the line is drawn &mdash; it is a presentation of activity, not an audited statistic.
        </p>
        <ul className="mt-3 grid gap-2 text-[13.5px] sm:grid-cols-2 lg:grid-cols-5">
          {METRICS.map((m) => <li key={m} className="rounded-2xl bg-mist px-3 py-2"><span className="font-semibold">{METRIC_LABEL[m]}</span><span className="block text-muted">weight {s.cfg.weights[m]}</span></li>)}
        </ul>
        <p className="mt-4 text-[13px] font-medium text-ink">{DISCLAIMER} Past activity says nothing about the future, and no return of any kind is promised or implied. Questions? <Link href="/support" className="text-brand underline-offset-2 hover:underline">Talk to us</Link>.</p>
      </section>
    </div>
  );
}
