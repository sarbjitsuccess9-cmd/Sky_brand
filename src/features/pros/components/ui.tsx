import Link from "next/link";
import { cn } from "@/lib/utils";

// Small server-safe building blocks for the partner panel and the public cards.
export function Card({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-[17px] font-bold tracking-tight">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Pill({ children, tone = "muted" }: { children: React.ReactNode; tone?: "ok" | "warn" | "sale" | "brand" | "muted" }) {
  const t = { ok: "bg-ok/10 text-ok", warn: "bg-gold/15 text-gold", sale: "bg-sale/10 text-sale", brand: "bg-brand-50 text-brand", muted: "bg-mist text-muted" }[tone];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold", t)}>{children}</span>;
}
export function Empty({ title, body, href, cta }: { title: string; body: string; href?: string; cta?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white/60 px-5 py-10 text-center">
      <p className="font-display text-lg font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">{body}</p>
      {href && cta && <Link href={href} className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white hover:bg-brand-600">{cta}</Link>}
    </div>
  );
}
export function Heading({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[26px] font-extrabold tracking-[-0.03em] sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-[14.5px] text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const when = (s: string | null | undefined) => (s ? new Date(s.replace(" ", "T")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
export function Stars({ value, size = "text-[14px]" }: { value: number; size?: string }) {
  const full = Math.round(value);
  return <span className={cn("tracking-tight text-gold", size)} aria-label={`${value.toFixed(1)} out of 5`}>{"★".repeat(full)}<span className="text-line">{"★".repeat(5 - full)}</span></span>;
}
