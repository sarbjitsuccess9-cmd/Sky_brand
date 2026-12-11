import { arrow, DOWN, fmtLevel, fmtPct, UP, type TickerItem } from "../shared";
import { cn } from "@/lib/utils";

/** Slow scrolling strip of index + sector levels. Pauses on hover; with reduced motion it is a plain, scrollable row. */
export function Ticker({ items, tone = "light" }: { items: TickerItem[]; tone?: "light" | "dark" }) {
  if (!items.length) return null;
  const dark = tone === "dark";
  const row = (hidden: boolean) => (
    <ul className={cn("flex shrink-0 items-center gap-6 pr-6", hidden && "motion-reduce:hidden")} aria-hidden={hidden || undefined}>
      {items.map((i) => (
        <li key={i.series} className="flex items-baseline gap-2 whitespace-nowrap text-[13px]">
          <span className={cn("font-mono text-[11.5px] font-semibold uppercase tracking-wide", dark ? "text-white/60" : "text-muted")}>{i.label}</span>
          <span className="font-display font-bold tabular-nums">{fmtLevel(i.value)}</span>
          <span className="font-semibold tabular-nums" style={{ color: i.chg24 > 0.05 ? UP : i.chg24 < -0.05 ? DOWN : undefined }}>{arrow(i.chg24)} {fmtPct(i.chg24)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border py-2.5 motion-reduce:overflow-x-auto", dark ? "border-white/10 bg-white/5 text-white" : "border-line bg-white text-ink")} role="region" aria-label="Sky market ticker, 24-hour change">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none" style={{ animationDuration: `${Math.max(24, items.length * 7)}s` }}>
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
