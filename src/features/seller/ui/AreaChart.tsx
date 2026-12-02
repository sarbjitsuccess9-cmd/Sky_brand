"use client";

import { useId, useState } from "react";
import { formatINR } from "@/lib/format";

export type SeriesPoint = { date: string; value: number; orders?: number };

/** Revenue area chart (themed with --phoenix-* tokens) with a hover readout. Dates are YYYY-MM-DD. */
export function AreaChart({ data, height = 230, label = "Revenue" }: { data: SeriesPoint[]; height?: number; label?: string }) {
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const W = 760;
  const H = height;
  const pad = { l: 46, r: 12, t: 14, b: 26 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const nice = Math.ceil(max / p) * p;
  const x = (i: number) => pad.l + (data.length < 2 ? 0 : (i / (data.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(" ");
  const fmtDay = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const h = hover !== null ? data[hover] : null;
  const ticks = [0, 0.5, 1].map((t) => t * nice);

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${label} chart`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1));
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--phoenix-primary)" stopOpacity=".3" />
            <stop offset="100%" stopColor="var(--phoenix-primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--phoenix-border-color)" strokeDasharray="3 5" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--phoenix-tertiary-color)">
              {t >= 1000 ? `${(t / 1000).toFixed(t >= 10000 ? 0 : 1)}k` : t.toFixed(0)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % Math.max(1, Math.floor(data.length / 6)) === 0 ? (
            <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--phoenix-tertiary-color)">
              {fmtDay(d.date)}
            </text>
          ) : null,
        )}
        {data.length > 1 && <path d={`${line} L${x(data.length - 1)} ${H - pad.b} L${x(0)} ${H - pad.b} Z`} fill={`url(#a${id})`} />}
        <path d={line} fill="none" stroke="var(--phoenix-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--phoenix-gray-400)" strokeOpacity=".5" />
            <circle cx={x(hover)} cy={y(h.value)} r="5" fill="var(--phoenix-primary)" stroke="var(--phoenix-card-bg)" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="glass-strong pointer-events-none absolute top-1 rounded-xl px-3 py-2 text-[12px]"
          style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 70px), calc(100% - 150px))` }}
        >
          <p className="ph-muted">{fmtDay(h.date)}</p>
          <p className="ph-strong font-extrabold tabular-nums">{formatINR(h.value)}</p>
          {h.orders !== undefined && <p className="ph-muted">{h.orders} orders</p>}
        </div>
      )}
    </div>
  );
}
