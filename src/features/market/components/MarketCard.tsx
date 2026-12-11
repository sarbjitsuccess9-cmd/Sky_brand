import Link from "next/link";
import { after } from "next/server";
import { ArrowRight, LineChart } from "lucide-react";
import { refreshIfStale } from "../aggregate";
import { marketOn } from "../access";
import { marketSnapshot } from "../queries";
import { arrow, DISCLAIMER_SHORT, DOWN, fmtLevel, fmtPct, UP, type Panel } from "../shared";
import { Spark } from "./Spark";
import { cn } from "@/lib/utils";

const chip = { background: "color-mix(in srgb, currentColor 8%, transparent)" } as const;

/**
 * The compact "Sky market" card for the users' panels. Renders nothing when the global switch (market_chart) or this panel's switch is off.
 *   <MarketCard panel="engine" />     tone="dark" on dark panels (network home), tone="seller" inside the Seller Hub theme.
 */
export async function MarketCard({ panel, tone = "light", className }: { panel: Exclude<Panel, "public">; tone?: "light" | "dark" | "seller"; className?: string }) {
  if (!(await marketOn(panel))) return null;
  try { after(() => refreshIfStale()); } catch { /* outside a request */ }
  const s = await marketSnapshot();
  const idx = s.index;
  const sortedUp = [...s.tiles].sort((a, b) => b.chg24 - a.chg24);
  const up = sortedUp.find((t) => t.chg24 > 0.05);
  const down = [...sortedUp].reverse().find((t) => t.chg24 < -0.05);
  const box = tone === "dark" ? "border border-white/10 bg-white/5 text-white backdrop-blur rounded-3xl" : tone === "seller" ? "ph-card ph-strong" : "border border-line bg-white text-ink shadow-card rounded-3xl";
  const sub = tone === "dark" ? "text-white/60" : tone === "seller" ? "ph-muted" : "text-muted";
  const faint = tone === "dark" ? "text-white/50" : tone === "seller" ? "ph-muted" : "text-faint";
  const link = tone === "dark" ? "text-glow" : tone === "seller" ? "ph-primary" : "text-brand";
  const col = (v: number) => (v > 0.05 ? UP : v < -0.05 ? DOWN : undefined);
  return (
    <section aria-label="Sky market activity index" className={cn("p-4 sm:p-5", box, className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]", sub)}><LineChart className="size-3.5" /> Sky market</p>
          {idx ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums">{fmtLevel(idx.value)}</span>
              <span className="text-[14px] font-semibold tabular-nums" style={{ color: col(idx.chg24) }}>{arrow(idx.chg24)} {fmtPct(idx.chg24)} <span className={cn("font-normal", faint)}>today</span></span>
            </p>
          ) : <p className={cn("mt-1 text-[14px]", sub)}>The index appears after the first hourly refresh.</p>}
          <p className={cn("text-[12px]", sub)}>How busy Sky Brand is right now — orders, sales, sign-ups and searches.</p>
        </div>
        <Link href="/market" className="hidden shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition hover:opacity-80 sm:inline-flex" style={chip}>Open <ArrowRight className="size-3.5" /></Link>
      </div>
      <Spark points={s.points} days={7} tone={tone === "dark" ? "dark" : "light"} className="mt-2 h-14 w-full" />
      {(up || down) && (
        <div className="mt-2 flex flex-wrap gap-2 text-[12.5px]">
          {up && <span className="rounded-full px-2.5 py-1 font-medium" style={chip}>{up.label} <b style={{ color: UP }}>{arrow(up.chg24)} {fmtPct(up.chg24)}</b></span>}
          {down && <span className="rounded-full px-2.5 py-1 font-medium" style={chip}>{down.label} <b style={{ color: DOWN }}>{arrow(down.chg24)} {fmtPct(down.chg24)}</b></span>}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className={cn("text-[11px] leading-snug", faint)}>{DISCLAIMER_SHORT}</p>
        <Link href="/market" className={cn("shrink-0 text-[12.5px] font-semibold sm:hidden", link)}>Open →</Link>
      </div>
    </section>
  );
}
