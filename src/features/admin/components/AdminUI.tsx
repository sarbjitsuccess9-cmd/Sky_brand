import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/* Server-safe building blocks for admin pages. */

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1 text-brand">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, bodyClass }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-line bg-white", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      <div className={cn("p-4", bodyClass)}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "brand" | "ok" | "warn" | "sale" | "dark";
  href?: string;
}) {
  const toneCls = { brand: "bg-brand-50 text-brand", ok: "bg-ok/10 text-ok", warn: "bg-warn/10 text-warn", sale: "bg-sale/10 text-sale", dark: "bg-ink text-white" }[tone];
  const body = (
    <div className="group relative h-full overflow-hidden rounded-2xl border border-line bg-white p-4 transition hover:border-ink/15 hover:shadow-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-muted">{label}</p>
        {icon && <span className={cn("grid size-8 place-items-center rounded-xl", toneCls)}>{icon}</span>}
      </div>
      <p className="mt-2 font-display text-[26px] font-bold leading-none tracking-tight tabular-nums text-ink">{value}</p>
      {hint && <p className="mt-1.5 text-[12px] text-muted">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

export const th = "whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-faint";
export const td = "px-3 py-2.5 align-middle";

export function Table({ head, children, className }: { head: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-2xl border border-line bg-white", className)}>
      <table className="w-full min-w-[720px] text-[13px]">
        <thead className="border-b border-line bg-mist/60">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

/** Prev / next pager that keeps the current filters in the URL. */
export function Pager({ page, total, pageSize, basePath, params }: { page: number; total: number; pageSize: number; basePath: string; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="mt-3 flex items-center justify-between text-[13px] text-muted">
      <span>
        {from}–{to} of {total.toLocaleString("en-IN")}
      </span>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Link href={href(page - 1)} className="grid size-8 place-items-center rounded-full border border-line bg-white hover:border-ink" aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </Link>
        ) : (
          <span className="grid size-8 place-items-center rounded-full border border-line opacity-40">
            <ChevronLeft className="size-4" />
          </span>
        )}
        <span className="px-2 tabular-nums">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link href={href(page + 1)} className="grid size-8 place-items-center rounded-full border border-line bg-white hover:border-ink" aria-label="Next page">
            <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span className="grid size-8 place-items-center rounded-full border border-line opacity-40">
            <ChevronRight className="size-4" />
          </span>
        )}
      </div>
    </div>
  );
}

/** Pill tabs implemented as links (keeps state in the URL). */
export function LinkTabs({ items, active }: { items: { href: string; label: string; count?: number; key: string }[]; active: string }) {
  return (
    <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition",
            active === t.key ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className={cn("rounded-full px-1.5 text-[11px]", active === t.key ? "bg-white/20" : "bg-mist")}>{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export const filterInput =
  "h-9 rounded-full border border-line bg-white px-3.5 text-[13px] text-ink outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";

export function Thumb({ src, alt = "", className }: { src?: string | null; alt?: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src || "/media/brand/mark.svg"} alt={alt} loading="lazy" className={cn("size-10 shrink-0 rounded-lg bg-mist object-cover", className)} />
  );
}
