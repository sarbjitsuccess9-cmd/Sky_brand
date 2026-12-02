import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveImage } from "@/lib/media";

// Seller Hub kit (server-safe). Styling comes from src/app/seller/seller.css (var(--phoenix-*) tokens),
// so every component follows light/dark mode automatically.

export type Tone = "primary" | "secondary" | "success" | "info" | "warning" | "danger";

export function Card({
  title,
  subtitle,
  action,
  className,
  bodyClassName,
  children,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("ph-card ph-rise", className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-extrabold tracking-tight">{title}</h2>}
            {subtitle && <p className="ph-muted mt-0.5 text-[12.5px]">{subtitle}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={cn("p-5", title || action ? "pt-3" : "", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Badge({ tone = "secondary", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return <span className={cn("ph-badge", `ph-badge-${tone}`, className)}>{children}</span>;
}

type BtnVariant = "primary" | "secondary" | "outline" | "phoenix" | "ghost" | "danger" | "soft-primary" | "soft-success" | "soft-warning" | "soft-danger" | "soft-info";
type BtnSize = "sm" | "md" | "lg";

export function btnClass(variant: BtnVariant = "primary", size: BtnSize = "md", icon = false, className?: string) {
  return cn("ph-btn", `ph-btn-${variant}`, size !== "md" && `ph-btn-${size}`, icon && "ph-btn-icon", className);
}

export function Btn({
  variant = "primary",
  size = "md",
  icon = false,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; icon?: boolean }) {
  return (
    <button className={btnClass(variant, size, icon, className)} {...rest}>
      {children}
    </button>
  );
}

export function LinkBtn({
  href,
  variant = "primary",
  size = "md",
  icon = false,
  className,
  children,
  ...rest
}: { href: string; variant?: BtnVariant; size?: BtnSize; icon?: boolean; className?: string; children: React.ReactNode } & Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>) {
  return (
    <Link href={href} className={btnClass(variant, size, icon, className)} {...rest}>
      {children}
    </Link>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="ph-rise mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="ph-primary text-[11px] font-extrabold uppercase tracking-[0.16em]">{eyebrow}</p>}
        <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]">{title}</h1>
        {subtitle && <p className="ph-muted mt-1 max-w-2xl text-[14px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  delta,
  hint,
  icon,
  tone = "primary",
  spark,
}: {
  label: string;
  value: React.ReactNode;
  delta?: number | null;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: Tone;
  spark?: number[];
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <div className="ph-card ph-rise overflow-hidden p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="ph-muted text-[12px] font-bold uppercase tracking-wider">{label}</p>
          <p className="ph-strong mt-1.5 text-[24px] font-extrabold tabular-nums leading-none">{value}</p>
        </div>
        {icon && (
          <span
            className="grid size-10 shrink-0 place-items-center rounded-2xl"
            style={{ background: `rgba(var(--phoenix-${tone}-rgb), 0.12)`, color: `var(--phoenix-${tone})` }}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className="text-[12px]">
          {delta !== undefined && delta !== null && (
            <span className="mr-1.5 inline-flex items-center font-bold" style={{ color: up ? "var(--phoenix-success)" : "var(--phoenix-danger)" }}>
              {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(delta).toFixed(0)}%
            </span>
          )}
          <span className="ph-muted">{hint}</span>
        </p>
        {spark && spark.length > 1 && <Sparkline values={spark} tone={tone} />}
      </div>
    </div>
  );
}

export function Sparkline({ values, tone = "primary", width = 84, height = 28 }: { values: number[]; tone?: Tone; width?: number; height?: number }) {
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - ((v - min) / (max - min || 1)) * (height - 4) - 2).toFixed(1)}`);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
      <polyline points={pts.join(" ")} fill="none" stroke={`var(--phoenix-${tone})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon && (
        <span className="grid size-14 place-items-center rounded-3xl" style={{ background: "rgba(var(--phoenix-primary-rgb), 0.1)", color: "var(--phoenix-primary)" }}>
          {icon}
        </span>
      )}
      <p className="ph-strong mt-1 text-[15px] font-extrabold">{title}</p>
      {body && <p className="ph-muted max-w-sm text-[13px]">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Scroll wrapper + .ph-table. Pass <thead>/<tbody> as children. */
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("-mx-5 overflow-x-auto", className)}>
      <table className="ph-table">{children}</table>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="ph-label">{label}</span>
      {children}
      {hint && <span className="ph-hint block">{hint}</span>}
    </label>
  );
}

export function Meter({ value, max = 100, tone = "primary" }: { value: number; max?: number; tone?: Tone }) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--phoenix-gray-100)" }}>
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: `var(--phoenix-${tone})` }} />
    </div>
  );
}

/** Product / avatar thumbnail with a neutral fallback. `fill` stretches it to its parent. */
export function Thumb({ src, alt = "", size = 44, rounded = "rounded-xl", fill = false }: { src: string | null | undefined; alt?: string; size?: number; rounded?: string; fill?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolveImage(src)}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={cn("shrink-0 object-cover", fill && "size-full", rounded)}
      style={fill ? { background: "var(--phoenix-gray-100)" } : { width: size, height: size, background: "var(--phoenix-gray-100)" }}
    />
  );
}
