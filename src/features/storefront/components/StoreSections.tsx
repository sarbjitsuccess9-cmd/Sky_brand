import Link from "next/link";
import { OffersSection, bookWord } from "@/features/models/components/OffersSection";
import type { OfferCard } from "@/features/models/server";
import { ArrowRight, BadgeCheck, Boxes, ChevronDown, FileText, AtSign, Leaf, Mail, MapPin, MessageCircle, Package, Phone, RotateCcw, ShieldCheck, Star, Truck } from "lucide-react";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { NewsletterForm } from "@/components/layout/NewsletterForm";
import { StoreProductCard } from "./StoreClient";
import type { ProductCardData } from "@/features/catalog/queries";
import type { Store, StoreReview } from "../queries";
import type { StorefrontSection } from "../types";
import { StoreChat } from "./StoreChat";
import { KIT_HEROES, KitContact, KitHero, KitProducts } from "./TemplateKits";
import { ContactVariant, FaqColumns, NEW_HEROES, NewHero, ProductsVariant, StoryVariant, TestimonialsVariant } from "./Variants";

export type StoreData = {
  store: Store;
  products: ProductCardData[];
  reviews: StoreReview[];
  gallery: string[];
  stats: { products: number; orders: number; rating: number };
  isOwner: boolean;
  /** Bookable offers (routes, rooms, services…). Present only for stores that sell this way. */
  offers?: OfferCard[];
};

const FALLBACK_GALLERY: Record<string, string[]> = {
  aurora: [media.hero.shopping, media.business.ecommerce, media.category.homeLiving, media.banner.privateLabel],
  midnight: [media.banner.workspaceGlow, media.product.perfume, media.banner.studio, media.hero.city],
  atelier: [media.category.homeLiving, media.product.armchair, media.product.candle, media.product.plant],
  verde: [media.banner.wellness, media.product.tea, media.product.honey, media.product.plant],
  volt: [media.business.ev, media.hero.city, media.product.eBike, media.product.electricScooter],
  bazaar: [media.business.importExport, media.banner.b2bWarehouse, media.business.manufacturing, media.business.logistics],
  ledger: ["/media/business/biz-trading.jpg", media.banner.b2bWarehouse, media.business.logistics, media.business.importExport],
  forge: [media.business.manufacturing, "/media/business/biz-construction.jpg", media.banner.b2bWarehouse, media.hero.city],
  saffron: [media.business.restaurant, media.product.tea, media.product.honey, "/media/categories/cat-kitchen.jpg"],
  counsel: ["/media/business/biz-legal-ca.jpg", media.banner.handshake, "/media/banners/banner-entrepreneur.jpg", media.banner.workspaceGlow],
  cloudline: [media.business.hosting, "/media/business/biz-it-software.jpg", media.banner.workspaceGlow, media.hero.city],
  apothecary: ["/media/business/biz-pharmacy-healthcare.jpg", media.banner.wellness, media.product.tea, media.product.plant],
  mono: ["/media/products/p-sunglasses.jpg", "/media/products/p-handbag.jpg", "/media/products/p-wristwatch.jpg", "/media/products/p-leather-jacket.jpg"],
  editorial: ["/media/banners/banner-studio-portrait.jpg", "/media/products/p-kurta.jpg", "/media/products/p-handbag.jpg", "/media/products/p-perfume.jpg"],
  luxe: ["/media/products/p-perfume.jpg", "/media/products/p-wristwatch.jpg", "/media/banners/banner-product-pedestal.jpg", "/media/products/p-handbag.jpg"],
  swiss: ["/media/products/p-desk-lamp.jpg", "/media/products/p-armchair.jpg", "/media/products/p-laptop.jpg", "/media/products/p-headphones.jpg"],
  pastel: ["/media/products/p-skincare-serum.jpg", "/media/products/p-candle.jpg", "/media/products/p-plant-pot.jpg", "/media/banners/banner-wellness.jpg"],
  brutal: ["/media/products/p-sneakers.jpg", "/media/products/p-backpack.jpg", "/media/products/p-leather-jacket.jpg", "/media/products/p-sunglasses.jpg"],
  nordic: ["/media/products/p-armchair.jpg", "/media/products/p-plant-pot.jpg", "/media/products/p-candle.jpg", "/media/products/p-coffee-maker.jpg"],
  gallery: ["/media/products/p-handbag.jpg", "/media/banners/banner-studio-portrait.jpg", "/media/products/p-perfume.jpg", "/media/products/p-sneakers.jpg"],
  kraft: ["/media/products/p-candle.jpg", "/media/products/p-honey.jpg", "/media/products/p-tea.jpg", "/media/products/p-plant-pot.jpg"],
  neon: ["/media/products/p-headphones.jpg", "/media/products/p-smartwatch.jpg", "/media/products/p-bluetooth-speaker.jpg", "/media/products/p-electric-scooter.jpg"],
};

const wrap = "mx-auto w-full max-w-[1560px] px-4 sm:px-6 lg:px-8";

function waLink(n?: string) {
  const digits = (n ?? "").replace(/[^0-9]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

function Heading({ d, eyebrow, title, className }: { d: StoreData; eyebrow?: string; title: string; className?: string }) {
  const t = d.store.theme;
  const upper = t.slug === "volt" || t.slug === "bazaar";
  return (
    <div className={cn("mb-8", className)}>
      {eyebrow && <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{eyebrow}</p>}
      <h2 className={cn("text-3xl leading-[1.02] sm:text-5xl", t.headingClass, upper && "uppercase")}>{title}</h2>
    </div>
  );
}

/* ── HERO ─────────────────────────────────────────────────────────────────────────────── */
function Hero({ d }: { d: StoreData }) {
  const { store, stats } = d;
  const t = store.theme;
  const s = store.settings;
  const b = store.business;
  const place = [b.city, b.state].filter(Boolean).join(", ");
  const cta = (
    <div className="mt-8 flex flex-wrap gap-3">
      <a href="#shop" className={cn("s-btn group inline-flex h-12 items-center gap-2 bg-[var(--s-accent)] px-6 text-[15px] font-semibold text-[var(--s-on-accent)] transition hover:brightness-110", t.pill)}>
        {bookWord(d, "Shop the collection")} <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </a>
      {s.contact.whatsapp && waLink(s.contact.whatsapp) && (
        <a href={waLink(s.contact.whatsapp)!} target="_blank" rel="noreferrer" className={cn("inline-flex h-12 items-center gap-2 border border-current/25 px-6 text-[15px] font-semibold transition hover:border-current", t.pill)}>
          <MessageCircle className="size-4" /> Chat on WhatsApp
        </a>
      )}
    </div>
  );
  const facts = (
    <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-[13px]">
      {[
        [String(stats.products), "products"],
        [stats.rating ? stats.rating.toFixed(1) : "New", stats.rating ? "avg rating" : "on Sky"],
        [place || "India", "based in"],
      ].map(([v, l]) => (
        <div key={l}>
          <p className={cn("text-2xl", t.headingClass)}>{v}</p>
          <p className="uppercase tracking-[0.14em] opacity-60">{l}</p>
        </div>
      ))}
    </div>
  );

  if (t.hero === "editorial") {
    // Atelier — NORD-style: huge brand name, product on a plinth, thin rules.
    return (
      <section className="relative overflow-hidden">
        <div className={cn(wrap, "pt-10")}>
          <div className="flex items-center justify-between border-b border-[var(--s-line)] pb-3 text-[11px] uppercase tracking-[0.2em] text-[var(--s-muted)]">
            <span>{s.tagline || "made to endure."}</span>
            <span>Est. {b.since ? new Date(b.since.replace(" ", "T")).getFullYear() : new Date().getFullYear()}</span>
          </div>
          <h1 className="pointer-events-none relative z-10 select-none text-center font-serif text-[22vw] uppercase leading-[0.82] tracking-[-0.04em] mix-blend-multiply sm:text-[17vw] xl:text-[15rem]">
            {b.name.split(" ")[0]}
          </h1>
        </div>
        <div className={cn(wrap, "relative mt-4 grid items-end gap-8 pb-16 md:-mt-[3.5vw] md:grid-cols-[1fr_1.1fr_1fr] xl:-mt-14")}>
          <div className="order-2 md:order-1">
            <p className="max-w-xs font-serif text-2xl leading-tight">{s.headline}</p>
            <a href="#shop" className="mt-6 inline-flex items-center gap-3 border-b border-[var(--s-ink)] pb-1 text-[13px] font-semibold uppercase tracking-[0.2em]">
              {bookWord(d, "Shop now")} <ArrowRight className="size-4" />
            </a>
          </div>
          <div className="order-1 md:order-2">
            <div className="relative mx-auto aspect-[4/5] max-w-md overflow-hidden bg-[var(--s-soft)] shadow-[0_60px_80px_-40px_rgb(0_0_0/0.45)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.heroImage} alt="" className="size-full animate-pan object-cover" />
            </div>
          </div>
          <div className="order-3 text-[14px] leading-relaxed text-[var(--s-muted)] md:text-right">
            <p>{s.intro}</p>
            <p className="mt-4 text-[11px] uppercase tracking-[0.2em]">Collection No. 1 · {place || "India"}</p>
          </div>
        </div>
      </section>
    );
  }

  if (t.hero === "full") {
    const volt = t.slug === "volt";
    return (
      <section className="relative isolate flex min-h-[78vh] items-end overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.heroImage} alt="" className="absolute inset-0 -z-20 size-full animate-pan object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[var(--s-bg)] via-[color-mix(in_srgb,var(--s-bg)_55%,transparent)] to-transparent" />
        {volt && <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[color-mix(in_srgb,var(--s-bg)_85%,transparent)] via-[color-mix(in_srgb,var(--s-bg)_40%,transparent)] to-transparent" />}
        {volt && (
          <>
            <div className="grid-lines absolute inset-0 -z-10 opacity-50" />
            <div className="absolute -right-24 top-10 -z-10 h-72 w-[60%] -skew-x-12 bg-[var(--s-accent)] opacity-20 blur-3xl" />
          </>
        )}
        {!volt && <div className="absolute left-1/2 top-1/3 -z-10 size-[520px] -translate-x-1/2 rounded-full bg-[var(--s-accent)] opacity-25 blur-[140px]" />}
        <div className={cn(wrap, "pb-14 pt-32", !volt && "text-center")}>
          <p className={cn("text-[13px] uppercase tracking-[0.24em] text-[var(--s-accent)]", !volt && "font-serif text-lg normal-case italic tracking-normal")}>{s.tagline}</p>
          <h1 className={cn("mt-3 max-w-5xl text-5xl leading-[0.92] sm:text-7xl lg:text-8xl", t.headingClass, volt ? "uppercase" : "mx-auto")}>{s.headline}</h1>
          <p className={cn("mt-5 max-w-xl text-[17px] leading-relaxed text-[var(--s-muted)]", !volt && "mx-auto")}>{s.intro}</p>
          <div className={cn(!volt && "flex justify-center")}>{cta}</div>
          <div className={cn(!volt && "flex justify-center")}>{facts}</div>
        </div>
        {volt && (
          <div className="absolute inset-x-0 bottom-0 overflow-hidden border-y border-[var(--s-line)] bg-[var(--s-accent)] py-2 text-[var(--s-on-accent)]">
            <div className="flex w-max animate-marquee gap-10 whitespace-nowrap text-[13px] font-extrabold uppercase tracking-[0.2em]">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i}>
                  {b.name} · {s.tagline.replace(/\.$/, "")} ·
                </span>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (t.hero === "banner") {
    // Bazaar — dense wholesale hero
    return (
      <section className={cn(wrap, "pt-6")}>
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className={cn("relative isolate flex min-h-[420px] items-end overflow-hidden p-8 text-white sm:p-12", t.card)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.heroImage} alt="" className="absolute inset-0 -z-20 size-full animate-pan object-cover" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />
            <div className="max-w-xl">
              <span className={cn("inline-block bg-[var(--s-accent)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--s-on-accent)]", t.pill)}>Wholesale · B2B</span>
              <h1 className="mt-4 font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-[-0.03em] sm:text-6xl">{s.headline}</h1>
              <p className="mt-4 text-[16px] text-white/80">{s.intro}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#shop" className={cn("inline-flex h-12 items-center gap-2 bg-[var(--s-accent)] px-6 font-semibold text-[var(--s-on-accent)]", t.pill)}>
                  {bookWord(d, "Browse catalogue")} <ArrowRight className="size-4" />
                </a>
                <a href="#contact" className={cn("inline-flex h-12 items-center gap-2 bg-white/10 px-6 font-semibold ring-1 ring-white/30 backdrop-blur", t.pill)}>
                  <FileText className="size-4" /> Request bulk quote
                </a>
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            {[
              [Boxes, "MOQ-friendly", "Order from 10 units. Tiered prices as you grow."],
              [FileText, "GST invoice", "Input credit on every order, e-way bills handled."],
              [Truck, "Pan-India freight", "Door pickup, tracked LTL/FTL to 19,000 pincodes."],
            ].map(([Icon, title, body], i) => {
              const I = Icon as typeof Boxes;
              return (
                <div key={i} className={cn("flex items-start gap-4 border border-[var(--s-line)] bg-[var(--s-soft)] p-5", t.card)}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--s-accent)] text-[var(--s-on-accent)]">
                    <I className="size-5" />
                  </span>
                  <span>
                    <span className="block font-display text-lg font-bold uppercase tracking-tight">{title as string}</span>
                    <span className="text-[13px] text-[var(--s-muted)]">{body as string}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  // split — Aurora (bright) / Verde (airy glass)
  const verde = t.slug === "verde";
  return (
    <section className="relative overflow-hidden">
      <div className={cn("absolute -right-40 -top-40 size-[640px] rounded-full opacity-60 blur-[120px]", verde ? "bg-[var(--s-accent)]/25" : "bg-[var(--s-accent)]/15")} />
      <div className={cn(wrap, "relative grid items-center gap-10 py-12 lg:grid-cols-[1fr_1.05fr] lg:py-20")}>
        <div>
          <p className="font-serif text-xl italic text-[var(--s-accent)]">{s.tagline}</p>
          <h1 className={cn("mt-3 text-5xl leading-[0.95] sm:text-6xl lg:text-7xl", t.headingClass)}>{s.headline}</h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-[var(--s-muted)]">{s.intro}</p>
          {cta}
          {facts}
        </div>
        <div className="relative">
          <div className={cn("relative aspect-[5/6] overflow-hidden shadow-[0_50px_100px_-40px_rgb(0_0_0/0.4)] sm:aspect-[4/4]", verde ? "rounded-[48px]" : t.card)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.heroImage} alt="" className="size-full animate-pan object-cover" />
          </div>
          <div className={cn("absolute -left-4 bottom-8 flex items-center gap-3 p-3 pr-5 shadow-lift sm:-left-8", verde ? "glass-light rounded-full" : cn("bg-[var(--s-bg)]", t.card))}>
            <span className="grid size-10 place-items-center rounded-full bg-[var(--s-accent)] text-[var(--s-on-accent)]">
              {verde ? <Leaf className="size-5" /> : <Truck className="size-5" />}
            </span>
            <span>
              <span className="block text-[14px] font-semibold">{verde ? "Clean & honest" : "Free delivery"}</span>
              <span className="text-[12px] text-[var(--s-muted)]">{verde ? "Nothing hidden" : "On orders over ₹999"}</span>
            </span>
          </div>
          <div className={cn("absolute -right-2 top-8 flex items-center gap-2 px-4 py-2.5 shadow-lift sm:-right-6", verde ? "glass-light rounded-full" : cn("bg-[var(--s-bg)]", t.card))}>
            <Star className="size-4 fill-gold text-gold" />
            <span className="text-[14px] font-semibold">{stats.rating ? `${stats.rating.toFixed(1)} rating` : "Just launched"}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── PRODUCTS ─────────────────────────────────────────────────────────────────────────── */
function Products({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const variant = t.slug === "atelier" || t.slug === "mono" ? "minimal" : t.slug === "bazaar" ? "dense" : t.dark ? "dark" : "default";
  const cols =
    t.slug === "bazaar" ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : t.slug === "atelier" ? "grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
  return (
    <section id="shop" className={cn(wrap, "scroll-mt-24 py-16")}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Heading d={d} eyebrow={`${d.products.length} ${d.products.length === 1 ? "product" : "products"}`} title={section.title || "Bestsellers"} className="mb-0" />
        {t.slug === "bazaar" && <span className="text-[13px] text-[var(--s-muted)]">Prices exclusive of GST · bulk tiers on request</span>}
      </div>
      <div className="mt-8">
        {d.products.length ? (
          <div className={cn("grid gap-4", cols)}>
            {d.products.map((p) => (
              <StoreProductCard key={p.id} p={p} slug={d.store.slug} card={t.card} pill={t.pill} variant={variant} />
            ))}
          </div>
        ) : (
          <div className={cn("flex flex-col items-center gap-3 border border-dashed border-[var(--s-line)] bg-[var(--s-soft)] px-6 py-16 text-center", t.card)}>
            <Package className="size-8 text-[var(--s-accent)]" />
            <p className={cn("text-2xl", t.headingClass)}>First collection coming soon</p>
            <p className="max-w-sm text-[14px] text-[var(--s-muted)]">Follow along — new products are being photographed right now.</p>
            {d.isOwner && (
              <Link href="/engine/products" className={cn("mt-2 inline-flex h-11 items-center gap-2 bg-[var(--s-accent)] px-5 text-[14px] font-semibold text-[var(--s-on-accent)]", t.pill)}>
                Add your first product <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ── BANNER ───────────────────────────────────────────────────────────────────────────── */
function Banner({ d }: { d: StoreData }) {
  const t = d.store.theme;
  const img = d.gallery[1] ?? d.gallery[0] ?? FALLBACK_GALLERY[t.slug]?.[0] ?? media.hero.shopping;
  const copy: Record<string, [string, string]> = {
    aurora: ["Made with care. Delivered with tracking.", "Every order is packed by hand, shipped insured and backed by 7-day returns."],
    midnight: ["After dark, everything glows.", "Limited pieces, signature packaging and white-glove delivery in 48 cities."],
    atelier: ["Raw textures.", "Natural materials and slow craft — pieces designed to be kept for decades."],
    verde: ["Feel lighter, every day.", "Third-party tested, clean-label and gentle on the planet."],
    volt: ["Zero emissions. Full throttle.", "Test rides every day. Easy EMI. Service at your doorstep."],
    bazaar: ["Bulk orders welcome.", "Tiered pricing from 10 units, private label from 100, export documentation handled."],
    ledger: ["Stock that keeps your shelves full.", "Tiered prices, GST invoices, credit for regular buyers and dispatch within 48 hours."],
    forge: ["Built to spec. Shipped on time.", "Send drawings or samples — we quote, prototype and run production at scale."],
    saffron: ["Cooked fresh, served warm.", "Seasonal ingredients, recipes we grew up with and a table waiting for you."],
    counsel: ["Clear advice. Fixed fees.", "Book a slot, share your documents securely and get it done — online or in person."],
    cloudline: ["Infrastructure you can forget about.", "Monitored 24×7, backed up daily and supported by engineers who answer."],
    apothecary: ["Care you can trust.", "Genuine medicines from authorised distributors, checked by a registered pharmacist."],
  };
  const [title, body] = copy[t.slug] ?? copy.aurora!;
  return (
    <section className={cn(wrap, "py-4")}>
      <div className={cn("relative isolate grid overflow-hidden md:grid-cols-2", t.card, t.dark ? "bg-[var(--s-soft)]" : t.slug === "atelier" ? "bg-[var(--s-soft)]" : "bg-[var(--s-ink)] text-[var(--s-bg)]")}>
        <div className="flex flex-col justify-center p-8 sm:p-14">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{d.store.business.name}</p>
          <h2 className={cn("mt-3 text-4xl leading-[0.98] sm:text-6xl", t.headingClass, (t.slug === "volt" || t.slug === "bazaar") && "uppercase")}>{title}</h2>
          <p className="mt-4 max-w-md text-[16px] leading-relaxed opacity-75">{body}</p>
          <a href="#shop" className={cn("mt-7 inline-flex h-12 w-fit items-center gap-2 bg-[var(--s-accent)] px-6 font-semibold text-[var(--s-on-accent)]", t.pill)}>
            {bookWord(d, "Explore")} <ArrowRight className="size-4" />
          </a>
        </div>
        <div className="relative min-h-72">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        </div>
      </div>
    </section>
  );
}

/* ── STORY ────────────────────────────────────────────────────────────────────────────── */
function Story({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const b = d.store.business;
  const img = b.banner ?? d.gallery[0] ?? d.store.settings.heroImage;
  return (
    <section id="story" className={cn(wrap, "grid scroll-mt-24 items-center gap-10 py-16 md:grid-cols-2")}>
      <div className={cn("relative aspect-[4/3] overflow-hidden", t.card)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt="" loading="lazy" className="size-full object-cover" />
        {b.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.logo} alt="" className="absolute bottom-4 left-4 size-16 rounded-2xl border-4 border-white object-cover shadow-lift" />
        )}
      </div>
      <div>
        <Heading d={d} eyebrow={section.title || "Our story"} title={d.store.settings.tagline ? d.store.settings.tagline.replace(/\.$/, "") : `The ${b.name} story`} />
        <p className="text-[17px] leading-relaxed text-[var(--s-muted)]">{b.description || d.store.settings.intro}</p>
        <div className="mt-8 flex items-center gap-4 border-t border-[var(--s-line)] pt-6">
          <span className="grid size-12 place-items-center rounded-full bg-[var(--s-accent)] font-bold text-[var(--s-on-accent)]">{b.owner.slice(0, 1)}</span>
          <div>
            <p className="font-semibold">{b.owner}</p>
            <p className="text-[13px] text-[var(--s-muted)]">
              Founder{b.city ? ` · ${b.city}` : ""} · on Sky since {formatDate(b.since, { month: "long", year: "numeric" })}
            </p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {[
            [ShieldCheck, "Verified seller"],
            [RotateCcw, "7-day returns"],
            [Truck, "Tracked delivery"],
          ].map(([Icon, label], i) => {
            const I = Icon as typeof ShieldCheck;
            return (
              <div key={i} className={cn("border border-[var(--s-line)] p-3 text-center", t.card)}>
                <I className="mx-auto size-5 text-[var(--s-accent)]" />
                <p className="mt-1.5 text-[12px] font-semibold">{label as string}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── GALLERY ──────────────────────────────────────────────────────────────────────────── */
function Gallery({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const pics = Array.from(new Set([...d.gallery, d.store.settings.heroImage, ...(FALLBACK_GALLERY[t.slug] ?? [])])).slice(0, 6);
  // 4 columns × 3 rows, every cell filled: big · wide / big · small · small / wide · wide
  const spans = ["md:col-span-2 md:row-span-2", "md:col-span-2", "", "", "md:col-span-2", "md:col-span-2"];
  return (
    <section id="gallery" className={cn(wrap, "py-16")}>
      <Heading d={d} eyebrow="Gallery" title={section.title || "In the wild"} />
      <div className="grid auto-rows-[160px] grid-cols-2 gap-3 sm:auto-rows-[200px] md:grid-cols-4">
        {pics.map((src, i) => (
          <div key={src + i} className={cn("group relative overflow-hidden bg-[var(--s-soft)]", t.card, spans[i])}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" loading="lazy" className="size-full object-cover transition duration-[1.2s] group-hover:scale-110" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── TESTIMONIALS ─────────────────────────────────────────────────────────────────────── */
function Testimonials({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  if (!d.reviews.length) return null;
  return (
    <section id="reviews" className="scroll-mt-24 bg-[var(--s-soft)] py-16">
      <div className={wrap}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Heading d={d} eyebrow={`${d.stats.rating ? d.stats.rating.toFixed(1) : "5.0"} ★ from verified buyers`} title={section.title || "Loved by customers"} className="mb-0" />
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {d.reviews.slice(0, 6).map((r) => (
            <figure key={r.id} className={cn("flex flex-col border border-[var(--s-line)] bg-[var(--s-bg)] p-6", t.card)}>
              <div className="flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={cn("size-4", i < Math.round(r.rating) ? "fill-gold text-gold" : "text-[var(--s-line)]")} />
                ))}
              </div>
              {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
              <blockquote className="mt-1 flex-1 text-[15px] leading-relaxed text-[var(--s-muted)]">“{r.review}”</blockquote>
              <figcaption className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--s-line)] pt-4 text-[13px]">
                <span className="font-semibold">{r.name}</span>
                <span className="flex items-center gap-1 truncate text-[var(--s-muted)]">
                  <BadgeCheck className="size-3.5 text-[var(--s-accent)]" /> {r.product_name}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── FAQ ──────────────────────────────────────────────────────────────────────────────── */
/** The storefront FAQ (shared by the accordion and two-column variants). */
export function faqItems(d: StoreData): [string, string][] {
  const t = d.store.theme;
  const b2b = t.slug === "bazaar" || t.slug === "ledger" || t.slug === "forge";
  return [
    ["How fast do you deliver?", "Orders ship within 24 hours on working days. Metro cities usually receive them in 2–4 days, the rest of India in 4–7 days, with live tracking."],
    ["What is your return policy?", "Changed your mind? Return unused items within 7 days of delivery for a full refund to your original payment method."],
    ["Which payment methods can I use?", "UPI, all major cards, net-banking and cash on delivery on eligible orders. Every order comes with a GST invoice."],
    [b2b ? "Do you offer bulk and wholesale pricing?" : "Do you take bulk or corporate orders?", "Yes — message us with quantities and delivery city. Tiered pricing starts from 10 units and private label from 100 units."],
    ["How can I reach you?", d.store.contactOpen ? `Call or WhatsApp ${d.store.settings.contact.phone ?? "us"}, or email ${d.store.settings.contact.email ?? "the store"}. We reply within a few hours.` : "Tap Message us and write to the store directly — chats are saved on Sky, and we reply within a few hours."],
  ];
}

function Faq({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const items = faqItems(d);
  return (
    <section id="faq" className={cn(wrap, "grid scroll-mt-24 gap-10 py-16 md:grid-cols-[0.8fr_1.2fr]")}>
      <Heading d={d} eyebrow="Help" title={section.title || "Questions"} />
      <div className="divide-y divide-[var(--s-line)] border-y border-[var(--s-line)]">
        {items.map(([q, a]) => (
          <details key={q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold">
              {q}
              <ChevronDown className="size-5 shrink-0 transition group-open:rotate-180" />
            </summary>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[var(--s-muted)]">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ── CONTACT ──────────────────────────────────────────────────────────────────────────── */
function Contact({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const c = d.store.settings.contact;
  const wa = waLink(c.whatsapp ?? c.phone);
  const cards = [
    c.phone && { icon: Phone, label: "Call us", value: c.phone, href: `tel:${c.phone.replace(/\s/g, "")}` },
    wa && { icon: MessageCircle, label: "WhatsApp", value: "Chat now — replies in minutes", href: wa },
    c.email && { icon: Mail, label: "Email", value: c.email, href: `mailto:${c.email}` },
    c.instagram && { icon: AtSign, label: "Instagram", value: c.instagram, href: null },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href: string | null }[];
  return (
    <section id="contact" className={cn(wrap, "scroll-mt-24 py-16")}>
      <div className={cn("grid overflow-hidden border border-[var(--s-line)] md:grid-cols-[1.1fr_1fr]", t.card)}>
        <div className="p-8 sm:p-12">
          <Heading d={d} eyebrow="Contact" title={section.title || "Visit or call us"} />
          <div className="grid gap-3 sm:grid-cols-2">
            {cards.map(({ icon: Icon, label, value, href }) => {
              const inner = (
                <>
                  <Icon className="size-5 text-[var(--s-accent)]" />
                  <span className="mt-3 block text-[12px] uppercase tracking-[0.16em] text-[var(--s-muted)]">{label}</span>
                  <span className="mt-0.5 block break-words font-semibold">{value}</span>
                </>
              );
              return href ? (
                <a key={label} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cn("block border border-[var(--s-line)] p-4 transition hover:border-[var(--s-accent)]", t.card)}>
                  {inner}
                </a>
              ) : (
                <div key={label} className={cn("border border-[var(--s-line)] p-4", t.card)}>
                  {inner}
                </div>
              );
            })}
          </div>
          {c.address && (
            <p className="mt-6 flex items-start gap-2 text-[15px]">
              <MapPin className="mt-0.5 size-5 shrink-0 text-[var(--s-accent)]" /> {c.address}
            </p>
          )}
          <StoreChat ownerId={d.store.ownerId} name={d.store.business.name} showUrgent={d.store.urgentOk} />
          <p className="mt-2 text-[13px] text-[var(--s-muted)]">Open Mon–Sat, 10 am – 8 pm</p>
        </div>
        <div className="relative min-h-72 bg-[var(--s-soft)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.gallery[2] ?? d.store.settings.heroImage} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <p className="absolute bottom-5 left-5 right-5 font-serif text-2xl italic text-white">“Come say hello — we love meeting the people we make things for.”</p>
        </div>
      </div>
    </section>
  );
}

function Newsletter({ d }: { d: StoreData }) {
  const t = d.store.theme;
  return (
    <section className={cn(wrap, "py-10")}>
      <div className={cn("grid items-center gap-6 bg-[var(--s-ink)] p-8 text-[var(--s-bg)] sm:p-12 md:grid-cols-2", t.card)}>
        <div>
          <p className={cn("text-3xl sm:text-4xl", t.headingClass)}>First to know.</p>
          <p className="mt-2 opacity-70">New drops, restocks and members-only offers from {d.store.business.name}.</p>
        </div>
        <NewsletterForm dark={!t.dark} />
      </div>
    </section>
  );
}

export function StoreSections({ d }: { d: StoreData }) {
  const t = d.store.theme;
  return (
    <>
      {d.store.settings.sections
        .filter((s) => s.enabled)
        .map((s) => {
          switch (s.type) {
            case "hero":
              return NEW_HEROES.has(t.hero) ? <NewHero key={s.id} d={d} /> : KIT_HEROES.has(t.hero) ? <KitHero key={s.id} d={d} /> : <Hero key={s.id} d={d} />;
            case "products":
              if (t.layout && t.layout !== "grid" && d.products.length) return <KitProducts key={s.id} d={d} section={s} />;
              return t.productLayout !== "grid" && d.products.length ? <ProductsVariant key={s.id} d={d} section={s} /> : <Products key={s.id} d={d} section={s} />;
            case "banner":
              return <Banner key={s.id} d={d} />;
            case "story":
              return t.storyStyle && t.storyStyle !== "split" ? <StoryVariant key={s.id} d={d} section={s} /> : <Story key={s.id} d={d} section={s} />;
            case "gallery":
              return <Gallery key={s.id} d={d} section={s} />;
            case "testimonials":
              return t.testimonialStyle && t.testimonialStyle !== "cards" ? <TestimonialsVariant key={s.id} d={d} section={s} /> : <Testimonials key={s.id} d={d} section={s} />;
            case "faq":
              return t.faqStyle === "columns" ? <FaqColumns key={s.id} d={d} section={s} items={faqItems(d)} /> : <Faq key={s.id} d={d} section={s} />;
            case "contact":
              if (t.enquiry) return <KitContact key={s.id} d={d} section={s} />;
              return t.contactStyle === "split" || t.contactStyle === "minimal" ? <ContactVariant key={s.id} d={d} section={s} /> : <Contact key={s.id} d={d} section={s} />;
            case "newsletter":
              return <Newsletter key={s.id} d={d} />;
            case "offers":
              return d.offers?.length ? <OffersSection key={s.id} d={d} section={s} /> : null;
            case "categories":
              return null;
            default:
              return null;
          }
        })}
    </>
  );
}
