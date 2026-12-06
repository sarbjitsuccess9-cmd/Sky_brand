import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { stripWebinars } from "../queries";
import { WebinarCard } from "./WebinarCard";

/**
 * "Upcoming webinars" rail for any page:  <WebinarStrip limit={4} topic="export" />
 * Promoted events (webinars.is_promoted / promo_weight) lead; the rest are soonest first. Renders nothing when empty.
 */
export async function WebinarStrip({ limit = 6, topic, country, title = "Upcoming webinars & events", description = "Free and paid sessions online and in your city. Pick one and save your seat.", className }: { limit?: number; topic?: string; country?: string; title?: string; description?: string; className?: string }) {
  const items = await stripWebinars({ limit, topic, country });
  if (!items.length) return null;
  return (
    <section className={cn("wrap", className)} aria-label={title}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <p className="eyebrow mb-2 text-brand">Webinars</p>
          <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{title}</h2>
          <p className="mt-1.5 text-[14px] text-muted">{description}</p>
        </div>
        <Link href="/webinars" className="group inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
          See all webinars <ArrowRight className="size-4 transition group-hover:translate-x-1" />
        </Link>
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        {items.map((w) => (
          <WebinarCard key={w.id} w={w} compact />
        ))}
      </div>
    </section>
  );
}
