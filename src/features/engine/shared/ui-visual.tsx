"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ArrowUpRight, Check, TrendingDown, TrendingUp } from "lucide-react";
import { CountUp } from "@/components/motion/Motion";
import { Reveal } from "@/components/motion/Reveal";
import { Img } from "@/components/ui/Bits";
import { Sparkline } from "./ui";
import { cn } from "@/lib/utils";

/* Visual kit for the Engine redesign: rings, KPI cards, journey, funnel, hero shells, illustrations.
   Presentational only — pass plain props (icons as elements). */

/** Circular progress that animates from 0 on mount. Children render in the middle. */
export function ProgressRing({
  value,
  size = 96,
  stroke = 9,
  from = "#0a6ad8",
  to = "#24b2ff",
  track = "rgba(148,163,184,.25)",
  className,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  from?: string;
  to?: string;
  track?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={from} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={on ? c * (1 - v / 100) : c}
          style={{ transition: "stroke-dashoffset 1.3s cubic-bezier(.16,1,.3,1)" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Animated KPI tile: count-up number, delta, sparkline and a tinted icon. */
export function KpiCard({
  label,
  value,
  prefix,
  suffix,
  decimals,
  delta,
  hint,
  spark,
  color = "#0a6ad8",
  icon,
  href,
  alert,
  delay = 0,
}: {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  delta?: number | null;
  hint?: string;
  spark?: number[];
  color?: string;
  icon: React.ReactNode;
  href?: string;
  alert?: boolean;
  delay?: number;
}) {
  const up = (delta ?? 0) >= 0;
  const body = (
    <div className={cn("group relative h-full overflow-hidden rounded-3xl border bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card sm:p-5", alert ? "border-gold/50" : "border-line")}>
      <div className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full opacity-[.12] blur-2xl" style={{ background: color }} />
      <div className="relative flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-muted">{label}</p>
        <span className="grid size-9 place-items-center rounded-2xl text-white" style={{ background: `linear-gradient(135deg, ${color}, ${color}bb)` }}>
          {icon}
        </span>
      </div>
      <p className="relative mt-2.5 font-display text-[26px] font-extrabold leading-none tracking-tight sm:text-[30px]">
        <CountUp to={value} prefix={prefix} suffix={suffix} decimals={decimals} />
      </p>
      <div className="relative mt-2 flex items-end justify-between gap-2">
        <div className="min-w-0 text-[12px]">
          {delta !== undefined && delta !== null && (
            <span className={cn("inline-flex items-center gap-1 font-semibold", up ? "text-ok" : "text-sale")}>
              {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
              {up ? "+" : ""}
              {delta.toFixed(0)}%
            </span>
          )}
          {hint && <span className={cn("block text-faint", delta !== undefined && delta !== null && "sm:inline sm:ml-1.5")}>{hint}</span>}
        </div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={color} className="-mb-1 h-8 w-20 shrink-0 sm:w-24" />}
      </div>
    </div>
  );
  return (
    <Reveal delay={delay} y={14} className="h-full">
      {href ? <Link href={href} className="block h-full">{body}</Link> : body}
    </Reveal>
  );
}

export type JourneyStep = { key: string; label: string; hint: string; done: boolean; href: string; icon: React.ReactNode };

/** Horizontal step journey. The first unfinished step glows as "you are here". */
export function Journey({ steps, dark }: { steps: JourneyStep[]; dark?: boolean }) {
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <div className="relative">
      <div className={cn("absolute left-[10%] right-[10%] top-[22px] h-[3px] rounded-full", dark ? "bg-white/15" : "bg-line")} />
      <div className="absolute left-[10%] top-[22px] h-[3px] rounded-full bg-gradient-to-r from-brand to-glow transition-all duration-1000" style={{ width: `${(Math.max(0, doneCount - (doneCount === steps.length ? 1 : 0)) / (steps.length - 1)) * 80}%` }} />
      <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => {
          const here = i === current;
          return (
            <li key={s.key}>
              <Link href={s.href} className="group flex min-h-[44px] flex-col items-center gap-1.5 px-0.5 text-center">
                <span
                  className={cn(
                    "relative grid size-11 place-items-center rounded-full ring-4 transition",
                    s.done ? "bg-ok text-white" : here ? "bg-brand text-white shadow-glow" : dark ? "bg-night-3 text-white/50" : "bg-white text-faint border border-line",
                    dark ? "ring-night" : "ring-white",
                  )}
                >
                  {here && <span className="absolute inset-0 animate-pulse-ring rounded-full ring-2 ring-brand" />}
                  {s.done ? <Check className="size-5" /> : s.icon}
                </span>
                <span className={cn("text-[11.5px] font-bold leading-tight sm:text-[12.5px]", dark ? (s.done || here ? "text-white" : "text-white/55") : s.done || here ? "text-ink" : "text-faint")}>{s.label}</span>
                <span className={cn("hidden text-[11px] leading-tight sm:block", dark ? "text-white/50" : "text-muted")}>{here ? "You are here" : s.hint}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Dark gradient hero shell used by every redesigned screen. */
export function HeroShell({ image, children, className, glow = "bg-brand/40" }: { image?: string; children: React.ReactNode; className?: string; glow?: string }) {
  return (
    <div className={cn("relative isolate overflow-hidden rounded-3xl bg-night p-5 text-white sm:p-8", className)}>
      {image && <Img src={image} alt="" className="absolute inset-0 -z-10 size-full opacity-30" loading="eager" />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/90 to-night/40" />
      <div className={cn("absolute -right-20 -top-24 -z-10 size-72 rounded-full blur-[90px]", glow)} />
      <div className="grid-lines-dark absolute inset-0 -z-10 opacity-40" />
      {children}
    </div>
  );
}

/** Small stat used inside hero shells. */
export function HeroStat({ value, label, prefix, suffix }: { value: number; label: string; prefix?: string; suffix?: string }) {
  return (
    <div className="rounded-2xl bg-white/[.07] px-3.5 py-2.5 ring-1 ring-white/10 backdrop-blur">
      <p className="font-display text-xl font-extrabold leading-none"><CountUp to={value} prefix={prefix} suffix={suffix} /></p>
      <p className="mt-1 text-[11px] font-medium text-white/60">{label}</p>
    </div>
  );
}

/** Conversion funnel: tapered bars, each relative to the first (with a readable minimum). */
export function Funnel({ stages }: { stages: { label: string; value: number; hint: string; color: string }[] }) {
  const top = Math.max(1, stages[0]?.value ?? 1);
  return (
    <ul className="space-y-2">
      {stages.map((s, i) => {
        const w = Math.min(100, Math.max(34, Math.round((s.value / top) * 100)));
        const prev = i ? stages[i - 1]!.value : 0;
        return (
          <li key={s.label} className="flex items-center gap-3">
            <div className="flex-1">
              <div className="flex h-12 items-center justify-between rounded-2xl px-4 text-white transition-all duration-1000" style={{ width: `${w}%`, background: `linear-gradient(90deg, ${s.color}, ${s.color}cc)`, marginInline: "auto" }}>
                <span className="truncate text-[13px] font-bold">{s.label}</span>
                <span className="font-display text-[15px] font-extrabold tabular-nums">{s.value.toLocaleString("en-IN")}</span>
              </div>
            </div>
            <p className="hidden w-32 shrink-0 text-[12px] leading-tight text-muted sm:block">
              {i > 0 && prev > 0 ? <b className="text-ink">{Math.round((s.value / prev) * 100)}% </b> : null}
              {s.hint}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** Round icon chip with a tinted background. */
export function IconBadge({ children, tone = "brand", size = "md" }: { children: React.ReactNode; tone?: "brand" | "ok" | "gold" | "violet" | "sale" | "ink"; size?: "sm" | "md" | "lg" }) {
  const t = { brand: "bg-brand-50 text-brand", ok: "bg-ok/10 text-ok", gold: "bg-gold/20 text-amber-700", violet: "bg-violet/10 text-violet", sale: "bg-sale/10 text-sale", ink: "bg-ink text-white" }[tone];
  const s = { sm: "size-8 rounded-xl", md: "size-10 rounded-2xl", lg: "size-12 rounded-2xl" }[size];
  return <span className={cn("grid shrink-0 place-items-center", t, s)}>{children}</span>;
}

export function ArrowLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex min-h-[44px] items-center gap-1 text-[13px] font-semibold text-brand", className)}>
      {children} <ArrowUpRight className="size-3.5" />
    </Link>
  );
}

/* ── Illustrations (inline SVG, brand palette) ─────────────────────────────────────────── */

export function IdeasIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 180" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="il-a" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fbbf24" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
        <linearGradient id="il-b" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#0a6ad8" /><stop offset="1" stopColor="#24b2ff" /></linearGradient>
      </defs>
      <path d="M10 150 C70 150 80 100 130 100 S200 120 240 70 S290 30 312 24" stroke="url(#il-b)" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" opacity=".7" />
      <g transform="translate(34 40)">
        <circle cx="30" cy="34" r="34" fill="url(#il-a)" opacity=".22" />
        <path d="M30 6a22 22 0 0 0-12 40v8a4 4 0 0 0 4 4h16a4 4 0 0 0 4-4v-8A22 22 0 0 0 30 6Z" fill="url(#il-a)" />
        <rect x="23" y="58" width="14" height="5" rx="2.5" fill="#fff" opacity=".8" />
        <path d="M30 0v-6M6 10l-5-4M54 10l5-4M-4 32h-6M64 32h6" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g transform="translate(118 70)">
        <rect width="62" height="52" rx="14" fill="#fff" opacity=".1" stroke="#fff" strokeOpacity=".25" />
        <path d="M14 20h34M14 30h24M14 40h16" stroke="#fff" strokeOpacity=".7" strokeWidth="4" strokeLinecap="round" />
        <circle cx="52" cy="8" r="8" fill="#8b5cf6" />
      </g>
      <g transform="translate(236 12)">
        <path d="M34 4c14 6 22 22 18 44l-12 8-14-6c-8-16-6-34 8-46Z" fill="url(#il-b)" />
        <circle cx="38" cy="26" r="7" fill="#fff" />
        <path d="M24 44l-12 10 8 2 4 8 6-12M52 46l8 10-8 2-4 6" stroke="#24b2ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M38 58c-2 10-2 16 0 24" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function DocsIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 260 170" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="dl-b" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#0a6ad8" /><stop offset="1" stopColor="#24b2ff" /></linearGradient>
        <linearGradient id="dl-g" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#12b76a" /><stop offset="1" stopColor="#6ee7b7" /></linearGradient>
      </defs>
      <rect x="40" y="26" width="110" height="136" rx="16" fill="#fff" opacity=".08" stroke="#fff" strokeOpacity=".2" transform="rotate(-8 95 94)" />
      <rect x="62" y="14" width="116" height="140" rx="16" fill="#fff" opacity=".14" stroke="#fff" strokeOpacity=".3" transform="rotate(4 120 84)" />
      <rect x="80" y="10" width="120" height="146" rx="16" fill="#fff" />
      <rect x="96" y="28" width="40" height="40" rx="10" fill="url(#dl-b)" />
      <path d="M106 48l7 7 12-14" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M146 34h38M146 46h28M146 58h34" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
      <path d="M96 86h88M96 100h70M96 114h80" stroke="#e2e8f0" strokeWidth="5" strokeLinecap="round" />
      <circle cx="196" cy="128" r="30" fill="url(#dl-g)" />
      <circle cx="196" cy="128" r="23" stroke="#fff" strokeOpacity=".6" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M185 128l8 8 14-16" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GrowthIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 280 170" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="gl-b" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#0a6ad8" /><stop offset="1" stopColor="#24b2ff" /></linearGradient>
        <linearGradient id="gl-a" x1="0" y1="1" x2="0" y2="0"><stop stopColor="#0a6ad8" stopOpacity="0" /><stop offset="1" stopColor="#24b2ff" stopOpacity=".5" /></linearGradient>
      </defs>
      <g stroke="#fff" strokeOpacity=".12"><path d="M20 140h250M20 105h250M20 70h250M20 35h250" /></g>
      <path d="M20 135 L70 112 L110 122 L160 80 L205 88 L262 28 V140 H20Z" fill="url(#gl-a)" />
      <path d="M20 135 L70 112 L110 122 L160 80 L205 88 L262 28" stroke="url(#gl-b)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {[[70, 112], [110, 122], [160, 80], [205, 88]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#05070d" stroke="#24b2ff" strokeWidth="3" />)}
      <g transform="translate(222 4)">
        <circle cx="40" cy="26" r="22" fill="#fbbf24" />
        <path d="M40 14v24M33 21c0-4 14-4 14 0s-14 4-14 8 14 4 14 0" stroke="#7c4a03" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}
