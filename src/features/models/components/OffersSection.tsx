import Link from "next/link";
import { ArrowRight, BedDouble, Bus, CalendarCheck, FileQuestion, Gavel, HandHeart, Home, Plane, Repeat, Ticket, Train, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import type { StoreData } from "@/features/storefront/components/StoreSections";
import type { StorefrontSection } from "@/features/storefront/types";
import { MODELS, type OfferKind } from "../models";

const ICON: Record<OfferKind, typeof Plane> = { route: Bus, room: BedDouble, service: CalendarCheck, event: Ticket, quote: FileQuestion, listing: Home, menu: UtensilsCrossed, plan: Repeat, auction: Gavel, campaign: HandHeart };
/** Hero button wording for stores that sell by booking: "Book seats" instead of "Shop now". Keeps the template's own words when there are products. */
export function bookWord(d: StoreData, fallback: string): string {
  const offers = d.offers ?? [];
  if (!offers.length || d.products.length) return fallback;
  const kinds = new Set(offers.map((o) => o.kind));
  return kinds.size === 1 ? MODELS.find((m) => m.kind === offers[0]!.kind)?.cta ?? fallback : "See what we offer";
}
export const kindIcon = (k: OfferKind, mode?: string | null) => (k === "route" ? (mode === "flight" ? Plane : mode === "train" ? Train : Bus) : ICON[k]);

/** The storefront block for businesses that sell routes, rooms, services, events, quotes or listings instead of (or besides) products. */
export function OffersSection({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const offers = d.offers ?? [];
  const cta = (k: OfferKind) => MODELS.find((m) => m.kind === k)?.cta ?? "View";
  const title = section.title || (offers.every((o) => o.kind === "route") ? "Routes & fares" : offers.every((o) => o.kind === "room") ? "Rooms & stays" : offers.every((o) => o.kind === "service") ? "Book a service" : offers.every((o) => o.kind === "event") ? "Events & tickets" : offers.every((o) => o.kind === "menu") ? "Our menu" : offers.every((o) => o.kind === "plan") ? "Plans & memberships" : offers.every((o) => o.kind === "auction") ? "Live auctions & tenders" : offers.every((o) => o.kind === "campaign") ? "Ways to support" : "What we offer");
  return (
    <section id={d.store.settings.sections.some((x) => x.type === "products" && x.enabled) ? "offers" : "shop"} className="mx-auto w-full max-w-[1560px] scroll-mt-24 px-4 py-16 sm:px-6 lg:px-8">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{offers.length} {offers.length === 1 ? "option" : "options"}</p>
      <h2 className={cn("mb-8 text-3xl leading-[1.02] sm:text-5xl", t.headingClass)}>{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {offers.map((o) => {
          const Icon = kindIcon(o.kind, o.mode);
          return (
            <Link key={o.id} href={`/store/${d.store.slug}/o/${o.slug}`} className={cn("group flex flex-col overflow-hidden border border-[var(--s-line)] bg-[var(--s-bg)] transition hover:border-[var(--s-accent)]", t.card)}>
              <div className="relative aspect-[16/10] bg-[var(--s-soft)]">
                {o.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={o.image} alt={o.title} loading="lazy" className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[var(--s-accent)]"><Icon className="size-12" /></div>}
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-5">
                {o.kind === "route" ? (
                  <p className="flex items-center gap-2 text-[17px] font-semibold"><Icon className="size-4 text-[var(--s-accent)]" /> {o.from_place} <ArrowRight className="size-3.5 text-[var(--s-muted)]" /> {o.to_place}</p>
                ) : <p className="text-[17px] font-semibold">{o.title}</p>}
                {o.kind === "route" && <p className="text-[13px] text-[var(--s-muted)]">{o.title}</p>}
                {o.kind !== "route" && (o.city || o.summary) && <p className="line-clamp-2 text-[13.5px] text-[var(--s-muted)]">{o.city ? `${o.city}${o.summary ? " · " : ""}` : ""}{o.summary}</p>}
                {o.kind === "menu" && o.tag && <p className="text-[12.5px] text-[var(--s-muted)]">{o.tag}</p>}
                {o.kind === "route" && o.summary && <p className="line-clamp-2 text-[13.5px] text-[var(--s-muted)]">{o.summary}</p>}
                <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                  <p className="text-[13px] text-[var(--s-muted)]">{o.tag && (o.kind === "campaign" || o.kind === "auction") ? <b className="text-[14px] text-[var(--s-ink)]">{o.tag}</b> : o.price ? <><span>From </span><b className="text-[18px] text-[var(--s-ink)]">{formatINR(o.price)}</b>{o.unit ? <span> {o.unit}</span> : null}</> : o.kind === "quote" ? "Price on request" : "Ask for price"}</p>
                  <span className={cn("inline-flex h-10 items-center gap-1.5 bg-[var(--s-accent)] px-4 text-[13px] font-semibold text-[var(--s-on-accent)]", t.pill)}>{cta(o.kind)} <ArrowRight className="size-3.5" /></span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
