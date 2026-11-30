import Link from "next/link";
import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { statusLabel, statusTone } from "@/features/orders/status";
import { cn } from "@/lib/utils";

/* Presentational pieces for Engine pages (server-safe, no hooks). */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5 text-brand">{eyebrow}</p>}
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[14px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  className,
  bodyClass,
  children,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  bodyClass?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border border-line bg-white", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[16px] font-bold tracking-tight">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn("p-5", bodyClass)}>{children}</div>
    </section>
  );
}

export function Sparkline({ values, className, color = "#1463ff" }: { values: number[]; className?: string; color?: string }) {
  const w = 120;
  const h = 36;
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const pts = values.map((v, i) => [values.length < 2 ? w : (i / (values.length - 1)) * w, h - 3 - ((v - min) / (max - min || 1)) * (h - 6)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]!.toFixed(1)} ${p[1]!.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1] ?? [w, h];
  const gid = `sp-${color.replace("#", "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-9 w-28", className)} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity=".25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {values.length > 1 && <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={`url(#${gid})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} />
    </svg>
  );
}

export function StatCard({
  label,
  value,
  delta,
  hint,
  spark,
  sparkColor,
  icon,
}: {
  label: string;
  value: string;
  delta?: number | null; // % vs previous period
  hint?: string;
  spark?: number[];
  sparkColor?: string;
  icon?: React.ReactNode;
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-medium uppercase tracking-wider text-faint">{label}</p>
        {icon && <span className="grid size-8 place-items-center rounded-xl bg-brand-50 text-brand transition group-hover:bg-brand group-hover:text-white">{icon}</span>}
      </div>
      <p className="mt-2 font-display text-[26px] font-bold leading-none tracking-tight tabular-nums sm:text-[28px]">{value}</p>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="text-[12px]">
          {delta !== undefined && delta !== null && (
            <span className={cn("inline-flex items-center gap-1 font-semibold", up ? "text-ok" : "text-sale")}>
              {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
              {up ? "+" : ""}
              {delta.toFixed(1)}%
            </span>
          )}
          {hint && <span className="ml-1.5 text-faint">{hint}</span>}
        </div>
        {spark && spark.length > 0 && <Sparkline values={spark} color={sparkColor} className="-mb-1" />}
      </div>
    </div>
  );
}

export function OrderStatusBadge({ status }: { status: number }) {
  return <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>;
}

export function ProgressBar({ value, className, tone = "brand" }: { value: number; className?: string; tone?: "brand" | "ok" | "gold" }) {
  const c = tone === "ok" ? "from-ok to-emerald-300" : tone === "gold" ? "from-gold to-amber-300" : "from-brand to-glow";
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-mist-2", className)}>
      <div className={cn("h-full rounded-full bg-gradient-to-r transition-all", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function QuickLink({ href, icon, title, body, external }: { href: string; icon: React.ReactNode; title: string; body: string; external?: boolean }) {
  return (
    <Link
      href={href}
      target={external ? "_blank" : undefined}
      className="group flex items-start gap-3 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-card"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mist text-ink transition group-hover:bg-brand group-hover:text-white">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[14px] font-semibold">
          {title} <ArrowUpRight className="size-3.5 text-faint transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{body}</span>
      </span>
    </Link>
  );
}

/** Simple responsive table wrapper (scrolls sideways on phones). */
export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-5 overflow-x-auto px-5">{children}</div>;
}

export const th = "whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-faint first:pl-0";
export const td = "whitespace-nowrap px-3 py-3 text-[13.5px] first:pl-0";
