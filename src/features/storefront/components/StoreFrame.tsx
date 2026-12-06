import Link from "next/link";
import { Suspense } from "react";
import { AtSign, Mail, MapPin, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { Mark } from "@/components/layout/Logo";
import { OwnerTools, type TemplateLite } from "./StoreClient";
import type { Store } from "../queries";
import { LAYOUT_COPY } from "../theme";
import { StoreHeader } from "./Variants";
import { StoreChat } from "./StoreChat";

/** Header + footer + theme wrapper shared by every storefront page. */
export function StoreFrame({ store, isOwner, templates, children }: { store: Store; isOwner: boolean; templates: TemplateLite[]; children: React.ReactNode }) {
  const t = store.theme;
  const s = store.settings;
  const b = store.business;
  const base = `/store/${store.slug}`;
  const upper = t.slug === "volt" || t.slug === "bazaar" || t.slug === "forge" || t.headingCase === "upper";
  const shopLabel = LAYOUT_COPY[t.layout ?? "grid"].nav;
  return (
    <div
      style={t.vars as React.CSSProperties}
      {...t.attrs}
      className={cn("s-root relative min-h-dvh bg-[var(--s-bg)] text-[var(--s-ink)] antialiased", t.fontClass, t.dark && "[color-scheme:dark]")}
    >
      {t.fontHref && <link rel="stylesheet" href={t.fontHref} precedence="default" />}
      {isOwner && (
        <Suspense fallback={null}>
          <OwnerTools slug={store.slug} current={s.template} templates={templates} />
        </Suspense>
      )}
      {s.announcement && (
        <div className="overflow-hidden bg-[var(--s-accent)] text-[var(--s-on-accent)]">
          <p className="mx-auto max-w-[1560px] truncate px-4 py-2 text-center text-[12px] font-semibold tracking-wide">{s.announcement}</p>
        </div>
      )}

      <StoreHeader
        store={store}
        nav={[
          ["#shop", shopLabel],
          ["#story", "Our story"],
          ["#reviews", "Reviews"],
          ["#contact", "Contact"],
        ]}
        upper={upper}
        overHero={s.sections.find((x) => x.enabled)?.type === "hero"}
      />

      <main>{children}</main>

      <footer className="mt-16 border-t border-[var(--s-line)] bg-[var(--s-soft)]">
        <div className="mx-auto grid max-w-[1560px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
          <div>
            <p className={cn("text-3xl", t.headingClass, upper && "uppercase")}>{b.name}</p>
            {s.tagline && <p className="mt-1 font-serif text-lg italic text-[var(--s-muted)]">{s.tagline}</p>}
            <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-[var(--s-muted)]">{s.intro}</p>
          </div>
          <div className="space-y-2.5 text-[14px]">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--s-muted)]">Shop</p>
            <a href={`${base}#shop`} className="block hover:text-[var(--s-accent)]">All products</a>
            <a href={`${base}#story`} className="block hover:text-[var(--s-accent)]">Our story</a>
            <a href={`${base}#faq`} className="block hover:text-[var(--s-accent)]">Shipping & returns</a>
            <Link href="/cart" className="block hover:text-[var(--s-accent)]">Your cart</Link>
          </div>
          <div className="space-y-2.5 text-[14px]">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--s-muted)]">Get in touch</p>
            {s.contact.phone && <p className="flex items-center gap-2"><Phone className="size-4 text-[var(--s-muted)]" /> {s.contact.phone}</p>}
            {s.contact.email && <p className="flex items-center gap-2"><Mail className="size-4 text-[var(--s-muted)]" /> {s.contact.email}</p>}
            {s.contact.address && <p className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-[var(--s-muted)]" /> {s.contact.address}</p>}
            {s.contact.instagram && <p className="flex items-center gap-2"><AtSign className="size-4 text-[var(--s-muted)]" /> {s.contact.instagram}</p>}
            <StoreChat ownerId={store.ownerId} name={b.name} showUrgent={store.urgentOk} className="flex flex-wrap gap-2 pt-1" />
          </div>
        </div>
        <div className="border-t border-[var(--s-line)]">
          <div className="mx-auto flex max-w-[1560px] flex-col items-center justify-between gap-3 px-4 py-5 text-[12px] text-[var(--s-muted)] sm:flex-row sm:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} {b.name}. Secure checkout · GST invoice · tracked delivery.</p>
            <Link href="/you" className="group flex items-center gap-2 rounded-full border border-[var(--s-line)] px-3 py-1.5 transition hover:border-[var(--s-ink)]">
              <Mark className="size-5" /> Powered by <span className="font-semibold text-[var(--s-ink)]">Sky Brand</span>
              <span className="hidden transition group-hover:inline">— start your own store →</span>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
