import Link from "next/link";
import { ArrowRight } from "lucide-react";
import "@/features/intent/editorial.css";
import { cn } from "@/lib/utils";

/* Magazine pieces (Round 8 · I): one typographic hierarchy for the hubs and long pages.
   Kicker (mono, numbered) → headline (display, serif italic accent) → lede (one calm paragraph) → content. */

export function Kicker({ n, children, dark, className }: { n?: string; children: React.ReactNode; dark?: boolean; className?: string }) {
  return (
    <p className={cn("mag-kicker", dark && "mag-kicker-dark", className)}>
      {n && <span className="mag-kicker-n">{n}</span>}
      <span>{children}</span>
    </p>
  );
}

/** A section opener: kicker, big headline with an italic accent, lede, optional link on the right. */
export function Lane({ n, kicker, title, accent, lede, href, hrefLabel = "See all", dark, as: H = "h2", className }: {
  n?: string; kicker?: string; title: string; accent?: string; lede?: string; href?: string; hrefLabel?: string; dark?: boolean; as?: "h1" | "h2" | "h3"; className?: string;
}) {
  return (
    <header className={cn("mb-8 grid items-end gap-x-10 gap-y-4 md:mb-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]", className)}>
      <div>
        {kicker && <Kicker n={n} dark={dark}>{kicker}</Kicker>}
        <H className={cn("mag-title mt-4", dark ? "text-white" : "text-ink")}>
          {title} {accent && <span className={dark ? "mag-accent-grad" : "mag-accent"}>{accent}</span>}
        </H>
      </div>
      <div className="flex flex-col gap-4 lg:items-start">
        {lede && <p className={cn("mag-lede max-w-xl", dark ? "text-white/70" : "text-muted")}>{lede}</p>}
        {href && (
          <Link href={href} className={cn("group inline-flex items-center gap-2 text-sm font-semibold", dark ? "text-glow" : "text-brand")}>
            {hrefLabel} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        )}
      </div>
    </header>
  );
}

/** Page masthead for hub pages (ideas, services…): dark band, huge type, one primary action, one quiet one. */
export function Masthead({ kicker, title, accent, lede, actions, aside, className }: {
  kicker: string; title: string; accent: string; lede: string; actions?: React.ReactNode; aside?: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("relative isolate overflow-hidden bg-night text-white", className)}>
      <div className="grid-lines-dark absolute inset-0 -z-10 opacity-30" />
      <div className="absolute -left-32 -top-20 -z-10 size-[520px] rounded-full bg-brand/45 blur-[150px]" />
      <div className="absolute -right-24 bottom-0 -z-10 size-[420px] rounded-full bg-glow/20 blur-[140px]" />
      <div className={cn("wrap grid items-center gap-10 py-14 sm:py-20 lg:py-24", aside && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]")}>
        <div>
          <Kicker dark>{kicker}</Kicker>
          <h1 className="mag-display mt-5">
            {title} <span className="mag-accent-grad">{accent}</span>
          </h1>
          <p className="mag-lede mt-6 max-w-xl text-white/70">{lede}</p>
          {actions && <div className="mt-8 flex flex-wrap gap-3">{actions}</div>}
        </div>
        {aside}
      </div>
    </section>
  );
}
