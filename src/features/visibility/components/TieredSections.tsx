import { Carousel } from "@/components/ui/Interactive";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { getTieredListing, type TieredOptions } from "../listing";
import type { ListedSection } from "../types";
import { Promoted } from "./Promoted";
import { RankCard } from "./RankCard";

const SLIDE = "basis-[46%] sm:basis-1/3 lg:basis-1/4 xl:basis-1/6";

/** Renders already-built sections (see getTieredListing). */
export function SectionsView({ sections, compact }: { sections: ListedSection[]; compact?: boolean }) {
  if (!sections.length) return <p className="rounded-2xl border border-dashed border-line p-8 text-center text-[14px] text-muted">Nothing to show here yet — check back soon.</p>;
  return (
    <div className="space-y-8 sm:space-y-10">
      {sections.map((s, n) => (
        <section key={s.key} aria-label={s.title}>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{n + 1} · {s.key === "promoted" ? "Highlighted" : s.key === "viewed" ? "Popular" : s.key === "sellers" ? "Selling fast" : "Just arrived"}</p>
              <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] sm:text-2xl">{s.title}</h3>
              {!compact && <p className="text-[13px] text-muted">{s.blurb}</p>}
            </div>
          </div>
          <Carousel slideClass={SLIDE} gap="gap-3 lg:gap-4">
            {s.items.map((it) => (
              <Promoted key={`${it.kind}-${it.id}`} label={s.key === "promoted" ? it.label : null} highlightId={it.highlightId}>
                {it.product ? <ProductCard p={it.product} /> : it.card ? <RankCard c={it.card} /> : null}
              </Promoted>
            ))}
          </Carousel>
        </section>
      ))}
    </div>
  );
}

/** <TieredSections kind="product" category={9} /> — the four tiers for one kind, fetched on the server. */
export async function TieredSections(o: TieredOptions & { compact?: boolean }) {
  const sections = await getTieredListing(o);
  return <SectionsView sections={sections} compact={o.compact} />;
}
