"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { arrow, candles, candleStep, DAY, DOWN, fmtDay, fmtLevel, fmtPct, fmtStamp, fmtTime, pctChange, RANGES, UP, type Candle, type Pt, type Range, type RawPt } from "../shared";

type P = Pt & Partial<Omit<RawPt, "t" | "v">>;
import { cn } from "@/lib/utils";

/**
 * Area / candlestick chart of the Sky Brand activity index (SVG only, sized from its own width, no animation).
 * Candles: open = previous candle's close, high/low = the extremes of the hourly levels inside it.
 * Admin mode adds an hourly orders strip and click-to-drill (a day opens in the drill-down below the chart).
 */
type Props = {
  points: P[];
  seedUntil?: number | null;
  tone?: "light" | "dark";
  drillBase?: string; // admin: clicking a day pushes `${drillBase}&day=YYYY-MM-DD`
  defaultRange?: Range;
  title?: string;
};

const nice = (min: number, max: number, n = 4) => {
  const span = Math.max(1e-6, max - min);
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  return { lo, hi, ticks };
};

export function MarketChart({ points, seedUntil, tone = "light", drillBase, defaultRange = "7D", title = "Sky Brand activity index" }: Props) {
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [range, setRange] = useState<Range>(defaultRange);
  const [view, setView] = useState<"area" | "candle">("area");
  const [hover, setHover] = useState<number | null>(null);
  const dark = tone === "dark";
  const admin = Boolean(drillBase);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(260, Math.round(el.clientWidth)));
    return () => ro.disconnect();
  }, []);

  const lastT = points[points.length - 1]?.t ?? 0;
  const spanAll = lastT - (points[0]?.t ?? lastT);
  const effRange: Range = RANGES.find((r) => r.key === range && (r.ms === Infinity || spanAll >= r.ms * 0.4)) ? range : "ALL";
  const vis = useMemo(() => {
    const ms = RANGES.find((r) => r.key === effRange)!.ms;
    return points.filter((p) => p.t >= lastT - ms);
  }, [points, effRange, lastT]);
  const step = candleStep(effRange, vis.length ? vis[vis.length - 1]!.t - vis[0]!.t : 0);
  const cs: Candle[] = useMemo(() => (view === "candle" ? candles(vis, step) : []), [vis, view, step]);
  const items = view === "candle" ? cs : vis;
  const n = items.length;

  const m = { l: w < 480 ? 38 : 46, r: w < 480 ? 8 : 14, t: 12, b: 24 };
  const H = Math.round(Math.min(330, Math.max(210, w * 0.5)));
  const volH = admin ? 54 : 0;
  const iw = w - m.l - m.r;
  const ih = H - m.t - m.b;
  const lows = view === "candle" ? cs.map((c) => c.l) : vis.map((p) => p.v);
  const highs = view === "candle" ? cs.map((c) => c.h) : vis.map((p) => p.v);
  const pad = Math.max(0.5, (Math.max(...highs, 1) - Math.min(...lows, 0)) * 0.08);
  const dom = nice(Math.min(...lows) - pad, Math.max(...highs) + pad);
  const y = (v: number) => m.t + ih - ((v - dom.lo) / Math.max(1e-6, dom.hi - dom.lo)) * ih;
  const t0 = view === "candle" ? (cs[0]?.t ?? 0) : (vis[0]?.t ?? 0);
  const t1 = view === "candle" ? (cs[cs.length - 1]?.end ?? 1) : (vis[vis.length - 1]?.t ?? 1);
  const x = (t: number) => m.l + (t1 === t0 ? iw / 2 : ((t - t0) / (t1 - t0)) * iw);
  const slot = view === "candle" && n ? iw / n : 0;
  const cx = (c: Candle) => (view === "candle" && n > 1 ? m.l + ((c.t + step / 2 - t0) / (t1 - t0)) * iw : x(c.t));

  const first = vis[0];
  const last = vis[vis.length - 1];
  const chg = first && last ? pctChange(last.v, first.v) : 0;
  const colorLine = dark ? "#22d3ee" : "#1463ff";
  const axis = dark ? "rgba(255,255,255,.55)" : "#8e96a8";
  const grid = dark ? "rgba(255,255,255,.1)" : "#e3e8f1";
  const gid = `mk-grad-${tone}`;

  const xTicks = useMemo(() => {
    if (!n) return [] as { t: number; label: string }[];
    const count = Math.max(2, Math.min(6, Math.floor(iw / 78)));
    const out: { t: number; label: string }[] = [];
    for (let i = 0; i < count; i++) {
      const t = t0 + ((t1 - t0) * i) / (count - 1);
      out.push({ t, label: t1 - t0 <= 2 * DAY ? fmtTime(t) : fmtDay(t) });
    }
    return out;
  }, [n, iw, t0, t1]);

  const areaPath = useMemo(() => {
    if (view !== "area" || !vis.length) return { line: "", fill: "" };
    const stride = Math.max(1, Math.ceil(vis.length / 360));
    const pts = vis.filter((_, i) => i % stride === 0 || i === vis.length - 1);
    const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
    const base = (m.t + ih).toFixed(1);
    return { line: d, fill: `${d} L${x(pts[pts.length - 1]!.t).toFixed(1)},${base} L${x(pts[0]!.t).toFixed(1)},${base} Z` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, vis, w, dom.lo, dom.hi, H]);

  // hourly orders strip (admin)
  const volBars = useMemo(() => {
    if (!admin) return [] as { t: number; v: number }[];
    const bucket = Math.max(3_600_000, Math.ceil((t1 - t0) / Math.max(1, Math.floor(iw / 6)) / 3_600_000) * 3_600_000);
    const map = new Map<number, number>();
    for (const p of vis) { const k = Math.floor(p.t / bucket) * bucket; map.set(k, (map.get(k) ?? 0) + (p.orders ?? 0)); }
    return [...map].map(([t, v]) => ({ t: t + bucket / 2, v }));
  }, [admin, vis, iw, t0, t1]);
  const volMax = Math.max(1, ...volBars.map((b) => b.v));

  function pick(clientX: number, el: SVGSVGElement): number | null {
    if (!n) return null;
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * w;
    let i: number;
    if (view === "candle") i = Math.max(0, Math.min(n - 1, Math.floor((px - m.l) / slot)));
    else {
      const t = t0 + ((px - m.l) / iw) * (t1 - t0);
      let lo = 0, hi = n - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (vis[mid]!.t < t) lo = mid + 1; else hi = mid; }
      const prev = vis[lo - 1];
      i = prev && Math.abs(prev.t - t) < Math.abs(vis[lo]!.t - t) ? lo - 1 : lo;
    }
    setHover(i);
    return i;
  }

  const hv = hover !== null && hover < n ? hover : null;
  const hItem = hv !== null ? items[hv]! : null;
  const hx = hItem ? (view === "candle" ? cx(hItem as Candle) : x((hItem as P).t)) : 0;
  const drill = (t: number) => { if (drillBase) router.push(`${drillBase}&day=${new Date(t).toISOString().slice(0, 10)}`); };

  const sumOrders = (from: number, to: number) => vis.reduce((a, p) => (p.t >= from && p.t < to ? a + (p.orders ?? 0) : a), 0);
  const sumGmv = (from: number, to: number) => vis.reduce((a, p) => (p.t >= from && p.t < to ? a + (p.gmv ?? 0) : a), 0);

  const seg = (on: boolean) => cn("h-9 min-w-10 rounded-full px-3 text-[12.5px] font-semibold transition-colors", on ? (dark ? "bg-white text-ink" : "bg-ink text-white") : dark ? "text-white/70 hover:bg-white/10" : "text-muted hover:bg-mist hover:text-ink");
  const rows = view === "candle" ? cs.slice(-14).reverse() : [];

  return (
    <div className={dark ? "text-white" : "text-ink"}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Time range" className={cn("flex items-center gap-0.5 rounded-full p-0.5", dark ? "bg-white/10" : "bg-mist")}>
          {RANGES.map((r) => <button key={r.key} type="button" onClick={() => { setRange(r.key); setHover(null); }} aria-pressed={effRange === r.key} className={seg(effRange === r.key)}>{r.label}</button>)}
        </div>
        <div role="group" aria-label="Chart type" className={cn("flex items-center gap-0.5 rounded-full p-0.5", dark ? "bg-white/10" : "bg-mist")}>
          <button type="button" onClick={() => setView("area")} aria-pressed={view === "area"} className={seg(view === "area")}>Area</button>
          <button type="button" onClick={() => setView("candle")} aria-pressed={view === "candle"} className={seg(view === "candle")}>Candles</button>
        </div>
      </div>

      <div ref={wrap} className="relative w-full select-none">
        <svg
          viewBox={`0 0 ${w} ${H + volH}`} width={w} height={H + volH} className="block max-w-full touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
          role="img" tabIndex={0}
          aria-label={`${title}, ${effRange}: ${last ? `now ${fmtLevel(last.v)}, ${fmtPct(chg)} over the period` : "no data yet"}. Arrow keys move through the points.`}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setHover(null)}
          onClick={(e) => { const i = pick(e.clientX, e.currentTarget); if (admin && i !== null) drill(items[i]!.t); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") { e.preventDefault(); setHover((h) => Math.max(0, (h ?? n) - 1)); }
            else if (e.key === "ArrowRight") { e.preventDefault(); setHover((h) => Math.min(n - 1, (h ?? -1) + 1)); }
            else if (e.key === "Enter" && admin && hItem) drill(view === "candle" ? (hItem as Candle).t : (hItem as P).t);
            else if (e.key === "Escape") setHover(null);
          }}
        >
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colorLine} stopOpacity={dark ? 0.35 : 0.22} /><stop offset="100%" stopColor={colorLine} stopOpacity="0" /></linearGradient>
          </defs>
          {dom.ticks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke={grid} strokeDasharray={v === dom.lo ? undefined : "3 4"} />
              <text x={m.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill={axis}>{Math.abs(v) >= 1000 ? Math.round(v) : +v.toFixed(1)}</text>
            </g>
          ))}
          {xTicks.map((tk, i) => <text key={tk.t} x={Math.min(w - m.r - 10, Math.max(m.l + 10, x(tk.t)))} y={H - 6} textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"} fontSize="11" fill={axis}>{tk.label}</text>)}

          {seedUntil && vis[0] && vis[0].t < seedUntil && (
            <g>
              <rect x={x(vis[0].t)} y={m.t} width={Math.max(0, x(Math.min(seedUntil, t1)) - x(vis[0].t))} height={ih} fill={dark ? "rgba(255,255,255,.06)" : "rgba(91,100,118,.08)"} />
              <text x={x(vis[0].t) + 6} y={m.t + 13} fontSize="10.5" fill={axis}>Illustrative starter history</text>
            </g>
          )}

          {view === "area" && areaPath.line && (
            <g>
              <path d={areaPath.fill} fill={`url(#${gid})`} />
              <path d={areaPath.line} fill="none" stroke={colorLine} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {last && <circle cx={x(last.t)} cy={y(last.v)} r="4.5" fill={colorLine} stroke={dark ? "#070b16" : "#fff"} strokeWidth="2" />}
            </g>
          )}

          {view === "candle" && cs.map((c, i) => {
            const up = c.c >= c.o;
            const col = up ? UP : DOWN;
            const bw = Math.max(2, Math.min(18, slot * 0.62));
            const top = y(Math.max(c.o, c.c));
            const bh = Math.max(1.5, Math.abs(y(c.o) - y(c.c)));
            return (
              <g key={c.t} opacity={hv !== null && hv !== i ? 0.55 : 1}>
                <line x1={cx(c)} x2={cx(c)} y1={y(c.h)} y2={y(c.l)} stroke={col} strokeWidth="1.5" />
                <rect x={cx(c) - bw / 2} y={top} width={bw} height={bh} rx="1.5" fill={up ? col : col} />
              </g>
            );
          })}

          {admin && volBars.map((b, i) => {
            const bw = Math.max(1.5, (iw / Math.max(1, volBars.length)) * 0.7);
            const bh = (b.v / volMax) * (volH - 18);
            return <rect key={i} x={x(b.t) - bw / 2} y={H + volH - 6 - bh} width={bw} height={bh} rx="1" fill={dark ? "#4d86ff" : "#85adff"}><title>{`${fmtStamp(b.t)}: ${b.v} orders`}</title></rect>;
          })}
          {admin && <text x={m.l} y={H + 12} fontSize="10.5" fill={axis}>Orders (strip)</text>}

          {hItem && (
            <g pointerEvents="none">
              <line x1={hx} x2={hx} y1={m.t} y2={m.t + ih} stroke={dark ? "rgba(255,255,255,.4)" : "#5b6476"} strokeDasharray="3 3" />
              {view === "area" && <circle cx={hx} cy={y((hItem as P).v)} r="4.5" fill={colorLine} stroke={dark ? "#070b16" : "#fff"} strokeWidth="2" />}
            </g>
          )}
        </svg>

        {hItem && (() => {
          const isC = view === "candle";
          const c = hItem as Candle;
          const p = hItem as P;
          const from = isC ? c.t : p.t;
          const to = isC ? c.end : p.t + 3_600_000;
          const left = Math.min(Math.max(hx - 80, 4), w - 184);
          const up = isC ? c.c >= c.o : true;
          return (
            <div className={cn("pointer-events-none absolute z-10 w-44 whitespace-nowrap rounded-xl px-3 py-2 text-[12px] shadow-lg", dark ? "bg-night-3 text-white ring-1 ring-white/15" : "bg-white text-ink ring-1 ring-line")} style={{ left, top: 4 }} role="status">
              <p className={dark ? "text-white/60" : "text-muted"}>{isC && step >= DAY ? fmtDay(c.t) : fmtStamp(from)}</p>
              {isC ? (
                <>
                  <p className="mt-0.5 font-display text-[15px] font-bold tabular-nums">{fmtLevel(c.c)} <span style={{ color: up ? UP : DOWN }}>{arrow(c.c - c.o)} {fmtPct(pctChange(c.c, c.o))}</span></p>
                  <p className={cn("mt-0.5 grid grid-cols-2 gap-x-2 tabular-nums", dark ? "text-white/70" : "text-muted")}><span>Open {fmtLevel(c.o)}</span><span>High {fmtLevel(c.h)}</span><span>Low {fmtLevel(c.l)}</span><span>Close {fmtLevel(c.c)}</span></p>
                </>
              ) : (
                <p className="mt-0.5 font-display text-[15px] font-bold tabular-nums">{fmtLevel(p.v)}</p>
              )}
              {admin && <p className={cn("mt-1 border-t pt-1 tabular-nums", dark ? "border-white/15 text-white/70" : "border-line text-muted")}>{sumOrders(from, to)} orders · ₹{Math.round(sumGmv(from, to)).toLocaleString("en-IN")}<br />Click to drill down</p>}
            </div>
          );
        })()}
      </div>

      <p className={cn("mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]", dark ? "text-white/60" : "text-muted")}>
        {last && <span>Now <b className={dark ? "text-white" : "text-ink"}>{fmtLevel(last.v)}</b> · <span style={{ color: chg >= 0 ? UP : DOWN }} className="font-semibold">{arrow(chg)} {fmtPct(chg)}</span> over {effRange === "ALL" ? "all history" : effRange}</span>}
        {view === "candle" && <span>Each candle = {step === 3_600_000 ? "1 hour" : step === 4 * 3_600_000 ? "4 hours" : step === DAY ? "1 day" : "1 week"}; green closed higher than it opened, red lower.</span>}
      </p>

      <details className="mt-2 text-[12px]">
        <summary className={cn("cursor-pointer font-semibold", dark ? "text-white/70" : "text-muted")}>View as a table</summary>
        <div className="mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead><tr className={dark ? "text-white/50" : "text-faint"}><th className="py-1 pr-3 font-semibold">When</th>{view === "candle" ? <><th className="pr-3 font-semibold">Open</th><th className="pr-3 font-semibold">High</th><th className="pr-3 font-semibold">Low</th><th className="font-semibold">Close</th></> : <th className="font-semibold">Index</th>}</tr></thead>
            <tbody>
              {view === "candle"
                ? rows.map((c) => <tr key={c.t} className={cn("border-t", dark ? "border-white/10" : "border-line")}><td className="py-1 pr-3">{step >= DAY ? fmtDay(c.t) : fmtStamp(c.t)}</td><td className="pr-3">{fmtLevel(c.o)}</td><td className="pr-3">{fmtLevel(c.h)}</td><td className="pr-3">{fmtLevel(c.l)}</td><td>{fmtLevel(c.c)}</td></tr>)
                : vis.slice(-24).reverse().map((p) => <tr key={p.t} className={cn("border-t", dark ? "border-white/10" : "border-line")}><td className="py-1 pr-3">{fmtStamp(p.t)}</td><td>{fmtLevel(p.v)}</td></tr>)}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
