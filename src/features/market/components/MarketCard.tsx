import Link from "next/link";
import { after } from "next/server";
import { ArrowRight, LineChart } from "lucide-react";
import { refreshIfStale } from "../aggregate";
import { marketOn } from "../access";
import { marketSnapshot } from "../queries";
import { arrow, DISCLAIMER_SHORT, DOWN, fmtLevel, fmtPct, UP, type Panel } from "../shared";
import { Spark } from "./Spark";
import { cn } from "@/lib/utils";

/**
 * The compact "Sky market" card for the users' panels. Renders nothing when the global switch (market_chart) or this panel's switch is off.
 * Usage: <MarketCard panel="engine" />  (tone="dark" on dark panels such as the network home).
 */
export async function MarketCard({ panel, tone = "light", className }: { panel: Exclude<Panel, "public">; tone?: "light" | "dark"; className?: string }) {
  if (!(await marketOn(panel))) return null;
  try { after(() => refreshIfStale()); } catch { /* outside a request */ }
  const s = await marketSnapshot();
  const dark = tone === "dark";
  const idx = s.index;
  const up = [...s.tiles].sort((a, b) => b.chg24 - a.chg24).filter((t) => t.chg24 > 0.05)[0];
  const down = [...s.tiles].sort((a, b) => a.chg24 - b.chg24).filter((t) => t.chg24 < -0.05)[0];
  return (
    <section aria-label="Sky market activity index" className={cn("rounded-3xl border p-4 sm:p-5", dark ? "border-white/10 bg-white/5 text-white backdrop-blur" : "border-line bg-white text-ink shadow-card", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em]", dark ? "text-white/60" : "text-muted")}><LineChart className="size-3.5" /> Sky market</p>
          {idx ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums">{fmtLevel(idx.value)}</span>
              <span className="text-[14px] font-semibold tabular-nums" style={{ color: idx.chg24 > 0.05 ? UP : idx.chg24 < -0.05 ? DOWN : undefined }}>{arrow(idx.chg24)} {fmtPct(idx.chg24)} <span className={cn("font-normal", dark ? "text-white/50" : "text-faint")}>today</span></span>
            </p>
          ) : <p className={cn("mt-1 text-[14px]", dark ? "text-white/60" : "text-muted")}>The index appears after the first hourly refresh.</p>}
          <p className={cn("text-[12px]", dark ? "text-white/55" : "text-muted")}>How busy Sky Brand is right now — orders, sales, sign-ups and searches.</p>
        </div>
        <Link href="/market" className={cn("hidden shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition sm:inline-flex", dark ? "bg-white/10 hover:bg-white/20" : "bg-mist hover:bg-mist-2")}>Open <ArrowRight className="size-3.5" /></Link>
      </div>
      <Spark points={s.points} days={7} tone={tone} className="mt-2 h-14 w-full" />
      {(up || down) && (
        <div className="mt-2 flex flex-wrap gap-2 text-[12.5px]">
          {up && <span className={cn("rounded-full px-2.5 py-1 font-medium", dark ? "bg-white/10" : "bg-mist")}>{up.label} <b style={{ color: UP }}>{arrow(up.chg24)} {fmtPct(up.chg24)}</b></span>}
          {down && <span className={cn("rounded-full px-2.5 py-1 font-medium", dark ? "bg-white/10" : "bg-mist")}>{down.label} <b style={{ color: DOWN }}>{arrow(down.chg24)} {fmtPct(down.chg24)}</b></span>}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className={cn("text-[11px] leading-snug", dark ? "text-white/50" : "text-faint")}>{DISCLAIMER_SHORT}</p>
        <Link href="/market" className={cn("shrink-0 text-[12.5px] font-semibold sm:hidden", dark ? "text-glow" : "text-brand")}>Open →</Link>
      </div>
    </section>
  );
}
