"use client";

import { useMemo, useState } from "react";
import { formatINR } from "@/lib/format";

export type Point = { date: string; value: number; orders?: number };

/** Revenue area chart with hover readout. Dates are YYYY-MM-DD. */
export function AreaChart({ data, height = 220 }: { data: Point[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = height;
  const pad = { l: 48, r: 12, t: 16, b: 28 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = useMemo(() => {
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / p) * p;
  }, [max]);
  const x = (i: number) => pad.l + (data.length < 2 ? 0 : (i / (data.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * nice);
  const fmtDay = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1));
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
        role="img"
        aria-label="Revenue over the last 30 days"
      >
        <defs>
          <linearGradient id="eng-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1463ff" stopOpacity=".28" />
            <stop offset="100%" stopColor="#1463ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e3e8f1" strokeDasharray="3 4" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-faint font-mono text-[10px]">
              {t >= 1000 ? `${(t / 1000).toFixed(t >= 10000 ? 0 : 1)}k` : t.toFixed(0)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % Math.max(1, Math.floor(data.length / 6)) === 0 ? (
            <text key={d.date} x={x(i)} y={H - 8} textAnchor="middle" className="fill-faint font-mono text-[10px]">
              {fmtDay(d.date)}
            </text>
          ) : null,
        )}
        {data.length > 1 && <path d={`${line} L${x(data.length - 1)} ${H - pad.b} L${x(0)} ${H - pad.b} Z`} fill="url(#eng-area)" />}
        <path d={line} fill="none" stroke="#1463ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {hover !== null && h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#05070d" strokeOpacity=".15" />
            <circle cx={x(hover)} cy={y(h.value)} r="5" fill="#1463ff" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-2 rounded-xl bg-ink px-3 py-2 text-[12px] text-white shadow-lift"
          style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 70px), calc(100% - 150px))` }}
        >
          <p className="text-white/60">{fmtDay(h.date)}</p>
          <p className="font-semibold tabular-nums">{formatINR(h.value)}</p>
          {h.orders !== undefined && <p className="text-white/60">{h.orders} orders</p>}
        </div>
      )}
    </div>
  );
}
