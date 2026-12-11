import { cn } from "@/lib/utils";

export const inputCls = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[14px] text-ink focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10";

export function Box({ title, right, children, className }: { title?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-white p-5 shadow-card", className)}>
      {(title || right) && <div className="mb-3 flex items-center justify-between gap-3">{title && <h2 className="font-display text-lg font-bold">{title}</h2>}{right}</div>}
      {children}
    </section>
  );
}

export function F({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-[12px] font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export const Btn = ({ children, tone = "brand", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "brand" | "dark" | "line" }) => (
  <button {...p} className={cn("inline-flex h-9 items-center rounded-full px-4 text-[13px] font-semibold transition", tone === "brand" ? "bg-brand text-white hover:bg-brand-700" : tone === "dark" ? "bg-ink text-white hover:bg-night" : "border border-line hover:border-brand hover:text-brand", p.className)}>{children}</button>
);

export const SevBadge = ({ s }: { s: string }) => (
  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", s === "error" ? "bg-sale/10 text-sale" : s === "warn" ? "bg-warn/10 text-warn" : "bg-mist text-muted")}>{s}</span>
);
