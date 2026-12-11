import { arrow, DOWN, fmtLevel, fmtPct, UP, type Tile } from "../shared";
import { cn } from "@/lib/utils";

/** Biggest risers and coolers over 24 hours across the sectors. */
export function Movers({ tiles, tone = "light", count = 4 }: { tiles: Tile[]; tone?: "light" | "dark"; count?: number }) {
  const dark = tone === "dark";
  const sorted = [...tiles].sort((a, b) => b.chg24 - a.chg24);
  const up = sorted.filter((t) => t.chg24 > 0.05).slice(0, count);
  const down = sorted.filter((t) => t.chg24 < -0.05).reverse().slice(0, count);
  const col = (title: string, list: Tile[], colr: string) => (
    <div>
      <h3 className={cn("mb-2 text-[12px] font-semibold uppercase tracking-wider", dark ? "text-white/60" : "text-faint")}>{title}</h3>
      {list.length ? (
        <ul className="space-y-1.5">
          {list.map((t) => (
            <li key={t.series} className="flex items-baseline justify-between gap-3 text-[13.5px]">
              <span className="min-w-0 truncate font-medium">{t.label}</span>
              <span className="shrink-0 tabular-nums"><span className={dark ? "text-white/60" : "text-muted"}>{fmtLevel(t.value)}</span> <b style={{ color: colr }}>{arrow(t.chg24)} {fmtPct(t.chg24)}</b></span>
            </li>
          ))}
        </ul>
      ) : <p className={cn("text-[13px]", dark ? "text-white/50" : "text-muted")}>Nothing here today.</p>}
    </div>
  );
  return <div className="grid gap-5 sm:grid-cols-2">{col("Warming up (24 h)", up, UP)}{col("Cooling down (24 h)", down, DOWN)}</div>;
}
