"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { inr, inrCompact } from "./primitives";

// Small animated SVG charts (no chart library). Bars grow, donut arcs draw, rows slide in — all skipped for reduced motion.
export const PALETTE = ["#1463ff", "#22d3ee", "#7c5cff", "#12b76a", "#ffb020", "#e5484d", "#8e96a8", "#0b4fe0"];
export type P = { key: string; label: string; value: number; extra?: number };

export function ColumnsChart({ points, height = 190, secondary, secondaryLabel = "GST" }: { points: P[]; height?: number; secondary?: boolean; secondaryLabel?: string }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const W = 600;
  const padL = 4;
  const padB = 22;
  const padT = 26;
  const bw = (W - padL) / points.length;
  const H = height;
  const ch = H - padB - padT;
  const empty = points.every((p) => p.value === 0);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Sales chart" onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <line key={g} x1={0} x2={W} y1={padT + ch * (1 - g)} y2={padT + ch * (1 - g)} stroke="#e3e8f1" strokeWidth="1" strokeDasharray={g === 1 ? "" : "3 4"} />
        ))}
        {points.map((p, i) => {
          const h = Math.max(p.value > 0 ? 3 : 0, (Math.max(0, p.value) / max) * ch);
          const x = padL + i * bw + bw * 0.16;
          const w = bw * 0.68;
          const y = padT + ch - h;
          const on = hover === i;
          return (
            <g key={p.key} onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)}>
              <rect x={padL + i * bw} y={0} width={bw} height={H} fill="transparent" />
              <motion.rect
                x={x} width={w} rx={Math.min(6, w / 2)}
                fill={on ? "#0b4fe0" : "#1463ff"} opacity={hover === null || on ? 1 : 0.5}
                initial={reduce ? false : { y: padT + ch, height: 0 }}
                animate={{ y, height: h }}
                transition={{ duration: 0.7, delay: reduce ? 0 : i * 0.035, ease: [0.22, 1, 0.36, 1] }}
              />
              {secondary && p.extra ? <rect x={x} width={w} y={padT + ch - Math.min(h, (p.extra / max) * ch)} height={Math.min(h, (p.extra / max) * ch)} rx={Math.min(6, w / 2)} fill="#22d3ee" opacity={0.85} /> : null}
              <text x={padL + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fill={on ? "#05070d" : "#8e96a8"} fontWeight={on ? 700 : 500}>{p.label}</text>
              {on && (
                <g>
                  <rect x={Math.min(W - 118, Math.max(2, padL + i * bw + bw / 2 - 59))} y={Math.max(0, y - 40)} width="116" height={secondary ? 36 : 24} rx="8" fill="#05070d" />
                  <text x={Math.min(W - 60, Math.max(60, padL + i * bw + bw / 2))} y={Math.max(0, y - 40) + 16} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{inr(p.value)}</text>
                  {secondary && <text x={Math.min(W - 60, Math.max(60, padL + i * bw + bw / 2))} y={Math.max(0, y - 40) + 30} textAnchor="middle" fontSize="10" fill="#85e3f5">{secondaryLabel} {inr(p.extra ?? 0)}</text>}
                </g>
              )}
            </g>
          );
        })}
        <text x={W} y={12} textAnchor="end" fontSize="10.5" fill="#8e96a8">peak {inrCompact(max)}</text>
      </svg>
      {empty && <p className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-faint">No sales in this period yet</p>}
    </div>
  );
}

export function DonutChart({ parts, centerLabel, format = inr }: { parts: P[]; centerLabel?: string; format?: (n: number) => string }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = 40;
  const c = 2 * Math.PI * r;
  let acc = 0;
  if (!total) return <p className="grid h-[150px] place-items-center text-[13px] text-faint">Nothing to show yet</p>;
  const focus = hover !== null ? parts[hover] : null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative size-[132px] shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" onMouseLeave={() => setHover(null)}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="#f3f6fb" strokeWidth="13" />
          {parts.map((p, i) => {
            const len = (p.value / total) * c;
            const off = acc;
            acc += len;
            return (
              <motion.circle
                key={p.key} cx="50" cy="50" r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth={hover === i ? 15 : 13}
                strokeDasharray={`${Math.max(0, len - 1.2)} ${c}`} strokeDashoffset={-off}
                initial={reduce ? false : { strokeDasharray: `0 ${c}` }} animate={{ strokeDasharray: `${Math.max(0, len - 1.2)} ${c}` }}
                transition={{ duration: 0.8, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                onMouseEnter={() => setHover(i)} style={{ cursor: "default" }}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">{focus ? focus.label : centerLabel ?? "Total"}</p>
            <p className="font-display text-[15px] font-bold tabular-nums">{format(focus ? focus.value : total)}</p>
          </div>
        </div>
      </div>
      <ul className="min-w-[130px] flex-1 space-y-1.5">
        {parts.map((p, i) => (
          <li key={p.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={cn("flex items-center gap-2 rounded-lg px-1.5 py-0.5 text-[12.5px] transition", hover === i && "bg-mist")}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="min-w-0 flex-1 truncate text-ink/80">{p.label}</span>
            <span className="font-semibold tabular-nums">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HBars({ rows, money = true, hint }: { rows: P[]; money?: boolean; hint?: (p: P) => string }) {
  const reduce = useReducedMotion();
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="grid h-[120px] place-items-center text-[13px] text-faint">Nothing to show yet</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <motion.li key={r.key} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05, duration: 0.35 }}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate font-medium">{r.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{money ? inr(r.value) : r.value.toLocaleString("en-IN")}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist">
            <motion.div className="h-full rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} initial={reduce ? false : { width: 0 }} animate={{ width: `${(r.value / max) * 100}%` }} transition={{ duration: 0.7, delay: 0.1 + i * 0.05, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          {hint && <p className="mt-0.5 text-[11px] text-faint">{hint(r)}</p>}
        </motion.li>
      ))}
    </ul>
  );
}
