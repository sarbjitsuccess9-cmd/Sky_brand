import { cn } from "@/lib/utils";

// Dark glass building blocks for the /network area.
export function Glass({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur sm:p-6", className)}>{children}</section>;
}

export function GlassStat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: "glow" | "violet" | "gold" | "brand" }) {
  const ring = accent === "glow" ? "from-glow/25" : accent === "violet" ? "from-[#a78bfa]/25" : accent === "gold" ? "from-amber-400/25" : "from-brand/30";
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br to-transparent p-4 sm:p-5", ring)}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight tabular-nums sm:text-[28px]">{value}</p>
      {hint && <p className="mt-1 text-[12px] text-white/50">{hint}</p>}
    </div>
  );
}

export function PageTitle({ eyebrow, title, accent, children }: { eyebrow: string; title: string; accent?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-glow">{eyebrow}</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
          {title} {accent && <span className="font-serif font-normal italic text-gradient">{accent}</span>}
        </h1>
      </div>
      {children}
    </div>
  );
}
