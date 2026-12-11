"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { arrow, fmtLevel, fmtPct, heat, KIND_LABEL, treemap, type SeriesKind, type Tile } from "../shared";
import { cn } from "@/lib/utils";

/**
 * Treemap-style heat map: tile area = share of the platform's activity over the last 7 days, colour = how that sector's activity index
 * moved (green up, red down; always with ▲/▼ and a signed number). Tabs switch between categories, states and member types.
 * With `drillBase` (admin) a tile opens its drill-down; otherwise tiles are read-only.
 */
export function Heatmap({ tiles, tone = "light", drillBase }: { tiles: Tile[]; tone?: "light" | "dark"; drillBase?: string }) {
  const kinds = (["category", "state", "type"] as SeriesKind[]).filter((k) => tiles.some((t) => t.kind === k));
  const [kind, setKind] = useState<SeriesKind>(kinds[0] ?? "category");
  const [win, setWin] = useState<"chg24" | "chg7">("chg24");
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const dark = tone === "dark";
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(260, Math.round(el.clientWidth)));
    return () => ro.disconnect();
  }, []);
  const active = kinds.includes(kind) ? kind : (kinds[0] ?? "category");
  const list = useMemo(() => tiles.filter((t) => t.kind === active), [tiles, active]);
  const h = Math.round(w < 520 ? w * 1.05 : w * 0.5);
  const laid = useMemo(() => treemap(list.map((t) => ({ ...t, size: t.size })), { x: 0, y: 0, w, h }), [list, w, h]);
  const seg = (on: boolean) => cn("h-9 rounded-full px-3 text-[12.5px] font-semibold transition-colors", on ? (dark ? "bg-white text-ink" : "bg-ink text-white") : dark ? "text-white/70 hover:bg-white/10" : "text-muted hover:bg-mist hover:text-ink");
  const pill = cn("flex items-center gap-0.5 rounded-full p-0.5", dark ? "bg-white/10" : "bg-mist");

  if (!tiles.length) return <p className={cn("rounded-2xl px-4 py-8 text-center text-[13px]", dark ? "bg-white/5 text-white/60" : "bg-mist text-muted")}>The map fills in as soon as the first hourly refresh has run.</p>;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Map by" className={pill}>
          {kinds.map((k) => <button key={k} type="button" aria-pressed={active === k} onClick={() => setKind(k)} className={seg(active === k)}>{KIND_LABEL[k]}</button>)}
        </div>
        <div role="group" aria-label="Change over" className={pill}>
          <button type="button" aria-pressed={win === "chg24"} onClick={() => setWin("chg24")} className={seg(win === "chg24")}>24 h</button>
          <button type="button" aria-pressed={win === "chg7"} onClick={() => setWin("chg7")} className={seg(win === "chg7")}>7 days</button>
        </div>
      </div>
      <div ref={ref} className="relative w-full overflow-hidden rounded-2xl" style={{ height: h }}>
        {laid.map((t) => {
          const pct = t[win];
          const c = heat(pct);
          const big = t.w > 92 && t.h > 54;
          const mid = t.w > 56 && t.h > 34;
          const inner = (
            <>
              {mid && <span className="block truncate text-[12.5px] font-bold leading-tight">{t.label}</span>}
              {mid && <span className="block text-[12px] font-semibold tabular-nums leading-tight">{arrow(pct)} {fmtPct(pct)}</span>}
              {big && <span className="mt-0.5 block truncate text-[11px] opacity-80 tabular-nums">Index {fmtLevel(t.value)}</span>}
            </>
          );
          const style: React.CSSProperties = { left: t.x, top: t.y, width: t.w, height: t.h, background: c.bg, color: c.fg, padding: mid ? 8 : 0 };
          const cls = "absolute box-border overflow-hidden border border-white/80 text-left leading-tight transition-[filter] hover:brightness-95 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-brand";
          const label = `${t.label}: ${fmtPct(pct)} over ${win === "chg24" ? "24 hours" : "7 days"}, index ${fmtLevel(t.value)}, ${t.orders7} orders in 7 days`;
          return drillBase ? (
            <Link key={t.series} href={`${drillBase}&series=${encodeURIComponent(t.series)}`} className={cls} style={style} aria-label={label} title={label}>{inner}</Link>
          ) : (
            <div key={t.series} className={cls} style={style} role="img" aria-label={label} title={label} tabIndex={0}>{inner}</div>
          );
        })}
      </div>
      <p className={cn("mt-2 text-[12px]", dark ? "text-white/60" : "text-muted")}>
        Tile size = share of platform activity in the last 7 days. Colour = change in that sector&rsquo;s activity index over {win === "chg24" ? "24 hours" : "7 days"} — <span className="font-semibold">green ▲ up, red ▼ down</span>, grey about flat.
      </p>
      <details className="mt-2 text-[12px]">
        <summary className={cn("cursor-pointer font-semibold", dark ? "text-white/70" : "text-muted")}>View as a table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead><tr className={dark ? "text-white/50" : "text-faint"}><th className="py-1 font-semibold">Sector</th><th className="font-semibold">Index</th><th className="font-semibold">24 h</th><th className="font-semibold">7 days</th></tr></thead>
          <tbody>
            {[...list].sort((a, b) => b[win] - a[win]).map((t) => (
              <tr key={t.series} className={cn("border-t", dark ? "border-white/10" : "border-line")}><td className="py-1 pr-2">{t.label}</td><td>{fmtLevel(t.value)}</td><td>{arrow(t.chg24)} {fmtPct(t.chg24)}</td><td>{arrow(t.chg7)} {fmtPct(t.chg7)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
