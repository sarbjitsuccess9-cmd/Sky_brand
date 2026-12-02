import Link from "next/link";
import { Suspense } from "react";
import { AtSign, Mail, MapPin, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { Mark } from "@/components/layout/Logo";
import { initials } from "@/lib/format";
import { OwnerTools, StoreCartButton, type TemplateLite } from "./StoreClient";
import type { Store } from "../queries";
import { LAYOUT_COPY } from "../theme";

/** Header + footer + theme wrapper shared by every storefront page. */
export function StoreFrame({ store, isOwner, templates, children }: { store: Store; isOwner: boolean; templates: TemplateLite[]; children: React.ReactNode }) {
  const t = store.theme;
  const s = store.settings;
  const b = store.business;
  const base = `/store/${store.slug}`;
  const upper = t.slug === "volt" || t.slug === "bazaar" || t.slug === "forge";
  const shopLabel = LAYOUT_COPY[t.layout ?? "grid"].nav;
  return (
    <div style={t.vars as React.CSSProperties} className={cn("min-h-dvh bg-[var(--s-bg)] text-[var(--s-ink)] antialiased", t.fontClass, t.dark && "[color-scheme:dark]")}>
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

      <header className={cn("sticky top-0 z-20 border-b border-[var(--s-line)] backdrop-blur-xl", t.dark ? "bg-[color-mix(in_srgb,var(--s-bg)_82%,transparent)]" : "bg-[color-mix(in_srgb,var(--s-bg)_88%,transparent)]")}>
        <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-4 px-4 sm:px-6 lg:h-[72px] lg:px-8">
          <Link href={base} className="flex min-w-0 items-center gap-3">
            {b.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo} alt={`${b.name} logo`} className={cn("size-10 object-cover", t.radius === "none" ? "rounded-none" : "rounded-xl")} />
            ) : (
              <span className="grid size-10 place-items-center rounded-xl bg-[var(--s-accent)] font-bold text-[var(--s-on-accent)]">{initials(b.name)}</span>
            )}
            <span className={cn("truncate text-xl", t.headingClass, upper && "uppercase")}>{b.name}</span>
          </Link>
          <nav className="mx-auto hidden items-center gap-1 md:flex">
            {[
              ["#shop", shopLabel],
              ["#story", "Our story"],
              ["#reviews", "Reviews"],
              ["#contact", "Contact"],
            ].map(([href, label]) => (
              <a key={href} href={`${base}${href}`} className={cn("rounded-full px-3.5 py-2 text-[14px] text-[var(--s-muted)] transition hover:text-[var(--s-ink)]", upper && "text-[12px] font-semibold uppercase tracking-[0.14em]")}>
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto md:ml-0">
            <StoreCartButton pill={t.pill} />
          </div>
        </div>
      </header>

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
