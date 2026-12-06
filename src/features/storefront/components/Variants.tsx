import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, AtSign, BadgeCheck, Mail, MapPin, MessageCircle, Phone, Quote, Sparkles, Star, Truck } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { StoreCartButton, StoreProductCard } from "./StoreClient";
import type { Store } from "../queries";
import { StoreChat } from "./StoreChat";
import type { StoreData } from "./StoreSections";
import type { StorefrontSection } from "../types";

// Layout variants for the premium templates (and any store whose owner picks them in Engine → Storefront).
// Each variant reads the same StoreData as the classic sections — only the layout changes.

const wrap = "mx-auto w-full max-w-[1560px] px-4 sm:px-6 lg:px-8";

function waLink(n?: string) {
  const digits = (n ?? "").replace(/[^0-9]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

/** Images to compose heroes from: hero, products, gallery (deduped). */
function pics(d: StoreData, n: number): string[] {
  const all = [d.store.settings.heroImage, ...d.products.map((p) => p.image_path), ...d.gallery].filter(Boolean);
  const out = [...new Set(all)];
  while (out.length < n) out.push(d.store.settings.heroImage);
  return out.slice(0, n);
}

function Cta({ d, label = "Shop the collection", className }: { d: StoreData; label?: string; className?: string }) {
  const t = d.store.theme;
  return (
    <a href="#shop" className={cn("s-btn group inline-flex h-12 items-center gap-2 bg-[var(--s-accent)] px-7 text-[15px] font-semibold text-[var(--s-on-accent)] transition hover:brightness-110", t.pill, className)}>
      {label} <ArrowRight className="size-4 transition group-hover:translate-x-1" />
    </a>
  );
}

/* ═══ HEADERS ═══════════════════════════════════════════════════════════════════════════ */
function Brand({ store, upper, mark = true, className }: { store: Store; upper?: boolean; mark?: boolean; className?: string }) {
  const t = store.theme;
  const b = store.business;
  return (
    <Link href={`/store/${store.slug}`} className={cn("flex min-w-0 items-center gap-3", className)}>
      {mark &&
        (b.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.logo} alt={`${b.name} logo`} className={cn("size-10 object-cover", t.radius === "none" ? "rounded-none" : "rounded-xl")} />
        ) : (
          <span className={cn("grid size-10 place-items-center bg-[var(--s-accent)] font-bold text-[var(--s-on-accent)]", t.radius === "none" ? "rounded-none" : "rounded-xl")}>{initials(b.name)}</span>
        ))}
      <span className={cn("truncate text-xl", t.headingClass, upper && "uppercase")}>{b.name}</span>
    </Link>
  );
}

export function StoreHeader({ store, nav, upper, overHero }: { store: Store; nav: [string, string][]; upper: boolean; overHero: boolean }) {
  const t = store.theme;
  const base = `/store/${store.slug}`;
  const glass = t.dark ? "bg-[color-mix(in_srgb,var(--s-bg)_82%,transparent)]" : "bg-[color-mix(in_srgb,var(--s-bg)_88%,transparent)]";
  const link = cn("px-3 py-2 text-[14px] text-[var(--s-muted)] transition hover:text-[var(--s-ink)]", upper && "text-[12px] font-semibold uppercase tracking-[0.14em]");
  const links = (cls?: string) =>
    nav.map(([href, label]) => (
      <a key={href} href={`${base}${href}`} className={cn(link, cls)}>
        {label}
      </a>
    ));

  switch (t.header) {
    case "centered":
      return (
        <header className={cn("sticky top-0 z-20 border-b border-[var(--s-line)] backdrop-blur-xl", glass)}>
          <div className="mx-auto grid h-16 max-w-[1560px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-6 lg:h-20 lg:px-8">
            <nav className="hidden items-center md:flex">{links().slice(0, 2)}</nav>
            <Brand store={store} upper={upper} mark={false} className="col-start-2 justify-center [&>span]:text-2xl lg:[&>span]:text-3xl" />
            <div className="col-start-3 flex items-center justify-end gap-1">
              <nav className="hidden items-center lg:flex">{links().slice(2)}</nav>
              <StoreCartButton pill={t.pill} />
            </div>
          </div>
        </header>
      );
    case "minimal":
      return (
        <header className={cn("sticky top-0 z-20", glass, "backdrop-blur-xl")}>
          <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-6 px-4 sm:px-6 lg:px-8">
            <Brand store={store} upper={upper} mark={false} className="[&>span]:text-[17px] [&>span]:tracking-tight" />
            <nav className="ml-auto hidden items-center md:flex">{links("text-[13px]")}</nav>
            <div className="ml-auto md:ml-0">
              <StoreCartButton pill={t.pill} />
            </div>
          </div>
        </header>
      );
    case "split":
      return (
        <header className="sticky top-0 z-20 border-b border-[var(--s-ink)] bg-[var(--s-bg)]">
          <div className="mx-auto grid max-w-[1560px] grid-cols-[1fr_auto] md:grid-cols-[1.4fr_repeat(4,1fr)_auto]">
            <div className="flex h-16 items-center border-r border-[var(--s-ink)] px-4 sm:px-6 lg:px-8">
              <Brand store={store} upper mark={false} className="[&>span]:text-[18px] [&>span]:font-bold" />
            </div>
            {nav.map(([href, label]) => (
              <a key={href} href={`${base}${href}`} className="hidden h-16 items-center border-r border-[var(--s-ink)] px-4 text-[12px] font-semibold uppercase tracking-[0.12em] transition hover:bg-[var(--s-accent)] hover:text-[var(--s-on-accent)] md:flex">
                {label}
              </a>
            ))}
            <div className="flex h-16 items-center px-3">
              <StoreCartButton pill="rounded-none" />
            </div>
          </div>
        </header>
      );
    case "transparent":
      if (overHero)
        return (
          <header className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/55 to-transparent text-white">
            <div className="mx-auto flex h-20 max-w-[1560px] items-center gap-4 px-4 sm:px-6 lg:px-8">
              <Brand store={store} upper={upper} mark={false} className="[&>span]:text-2xl" />
              <nav className="mx-auto hidden items-center md:flex">
                {nav.map(([href, label]) => (
                  <a key={href} href={`${base}${href}`} className="px-3 py-2 text-[13px] font-medium uppercase tracking-[0.14em] text-white/80 transition hover:text-white">
                    {label}
                  </a>
                ))}
              </nav>
              <div className="ml-auto md:ml-0 [&_a]:border-white/40 [&_a]:text-white">
                <StoreCartButton pill={t.pill} />
              </div>
            </div>
          </header>
        );
      break;
    case "brutal":
      return (
        <header className="sticky top-0 z-20 border-b-[3px] border-[var(--s-ink)] bg-[var(--s-bg)]">
          <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-3 px-4 sm:px-6 lg:h-[72px] lg:px-8">
            <Link href={base} className="border-2 border-[var(--s-ink)] bg-[var(--s-accent)] px-3 py-1 text-[var(--s-on-accent)] shadow-[3px_3px_0_var(--s-ink)]">
              <span className={cn("text-xl uppercase", t.headingClass)}>{store.business.name}</span>
            </Link>
            <nav className="mx-auto hidden items-center gap-2 md:flex">
              {nav.map(([href, label]) => (
                <a key={href} href={`${base}${href}`} className="border-2 border-[var(--s-ink)] px-3 py-1 text-[12px] font-bold uppercase transition hover:bg-[var(--s-ink)] hover:text-[var(--s-bg)]">
                  {label}
                </a>
              ))}
            </nav>
            <div className="ml-auto md:ml-0">
              <StoreCartButton pill="rounded-none" />
            </div>
          </div>
        </header>
      );
  }
  // classic (default)
  return (
    <header className={cn("sticky top-0 z-20 border-b border-[var(--s-line)] backdrop-blur-xl", glass)}>
      <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-4 px-4 sm:px-6 lg:h-[72px] lg:px-8">
        <Brand store={store} upper={upper} />
        <nav className="mx-auto hidden items-center gap-1 md:flex">{links("rounded-full px-3.5")}</nav>
        <div className="ml-auto md:ml-0">
          <StoreCartButton pill={t.pill} />
        </div>
      </div>
    </header>
  );
}

/* ═══ HEROES ════════════════════════════════════════════════════════════════════════════ */
export const NEW_HEROES = new Set(["minimal", "cover", "fullbleed", "swiss", "blob", "brutal", "airy", "gallery"]);

export function NewHero({ d }: { d: StoreData }) {
  const { store, stats } = d;
  const t = store.theme;
  const s = store.settings;
  const b = store.business;
  const place = [b.city, b.state].filter(Boolean).join(", ") || "India";
  const headline = s.headline || b.name;
  const [hero, p1, p2, p3, p4, p5] = pics(d, 6);

  switch (t.hero) {
    case "minimal":
      return (
        <section className={cn(wrap, "relative overflow-hidden pb-10 pt-14 sm:pt-20 lg:pt-24")}>
          {t.dark && <div aria-hidden className="pointer-events-none absolute -top-40 left-1/3 size-[640px] rounded-full bg-[var(--s-accent)] opacity-25 blur-[140px]" />}
          <p className="relative text-[12px] font-medium uppercase tracking-[0.28em] text-[var(--s-muted)]">
            {place} {s.tagline && <span className="normal-case tracking-normal">· {s.tagline}</span>}
          </p>
          <h1 className={cn("relative mt-6 max-w-[15ch] text-[clamp(3rem,10vw,9rem)] leading-[0.9]", t.headingClass)}>{headline}</h1>
          <div className="relative mt-10 grid items-end gap-8 md:grid-cols-[1fr_1.5fr] lg:mt-14">
            <div>
              <p className="max-w-md text-[16px] leading-relaxed text-[var(--s-muted)]">{s.intro}</p>
              <div className="mt-8">
                <Cta d={d} />
              </div>
            </div>
            <div className={cn("relative aspect-[16/9] overflow-hidden bg-[var(--s-soft)]", t.card)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero} alt="" className="absolute inset-0 size-full object-cover" />
            </div>
          </div>
        </section>
      );

    case "cover":
      return (
        <section className="relative isolate flex min-h-[92vh] flex-col overflow-hidden text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hero} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/5 to-black/70" />
          <div className={cn(wrap, "pt-6")}>
            <div className="flex items-center justify-between border-b border-white/40 pb-2 text-[11px] uppercase tracking-[0.3em] text-white/80">
              <span>No. 01</span>
              <span suppressHydrationWarning>{new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
              <span>{place}</span>
            </div>
            <p className={cn("mt-2 text-center text-[clamp(3.5rem,14vw,12rem)] leading-[0.85]", t.headingClass)}>{b.name}</p>
          </div>
          <div className={cn(wrap, "mt-auto grid gap-8 pb-12 md:grid-cols-[1.4fr_1fr] md:items-end")}>
            <div>
              {s.tagline && <p className="font-serif text-xl italic text-white/85">{s.tagline}</p>}
              <h1 className={cn("mt-2 max-w-2xl text-4xl leading-[1.02] sm:text-6xl", t.headingClass)}>{headline}</h1>
              <a href="#shop" className="mt-7 inline-flex items-center gap-2 border-b border-white pb-1 text-[14px] font-semibold uppercase tracking-[0.2em]">
                Read the collection <ArrowRight className="size-4" />
              </a>
            </div>
            <ul className="hidden space-y-3 border-l border-white/40 pl-6 md:block">
              {d.products.slice(0, 3).map((p, i) => (
                <li key={p.id} className="text-[15px]">
                  <span className="mr-3 font-mono text-[12px] text-white/60">0{i + 1}</span>
                  {p.name}
                </li>
              ))}
              {!d.products.length && <li className="text-[15px] text-white/80">{s.intro.slice(0, 90)}</li>}
            </ul>
          </div>
        </section>
      );

    case "fullbleed":
      return (
        <section className="relative isolate grid min-h-[94vh] place-items-center overflow-hidden text-center text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hero} alt="" className="absolute inset-0 -z-10 size-full scale-105 object-cover" />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgb(0_0_0/0.25),rgb(0_0_0/0.75))]" />
          <div className="px-4">
            <p className="flex items-center justify-center gap-4 text-[11px] uppercase tracking-[0.4em] text-[var(--s-accent)]">
              <span className="h-px w-10 bg-current" /> {s.tagline || "Maison"} <span className="h-px w-10 bg-current" />
            </p>
            <h1 className={cn("mx-auto mt-6 max-w-4xl text-5xl leading-[1.02] sm:text-7xl lg:text-8xl", t.headingClass)}>{headline}</h1>
            <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-white/75">{s.intro}</p>
            <a href="#shop" className="mt-10 inline-flex h-12 items-center gap-3 border border-[var(--s-accent)] px-9 text-[12px] font-semibold uppercase tracking-[0.3em] text-[var(--s-accent)] transition hover:bg-[var(--s-accent)] hover:text-black">
              Discover
            </a>
          </div>
          <ArrowDown className="absolute bottom-8 left-1/2 size-5 -translate-x-1/2 animate-bounce text-white/60" />
        </section>
      );

    case "swiss":
      return (
        <section className="border-b border-[var(--s-ink)]">
          <div className="mx-auto grid max-w-[1560px] md:grid-cols-12">
            <div className="flex flex-col justify-between border-[var(--s-ink)] p-4 sm:p-6 md:col-span-7 md:border-r lg:p-8">
              <div className="flex items-start justify-between">
                <span className="font-mono text-[12px] uppercase tracking-[0.2em]">Index · {place}</span>
                <span className="text-[clamp(4rem,9vw,8rem)] font-bold leading-none text-[var(--s-accent)]">01</span>
              </div>
              <h1 className={cn("mt-8 text-[clamp(2.75rem,7vw,6.5rem)] leading-[0.92]", t.headingClass)}>{headline}</h1>
              <div className="mt-10 grid gap-6 border-t border-[var(--s-ink)] pt-6 sm:grid-cols-[1fr_auto] sm:items-end">
                <p className="max-w-md text-[15px] leading-relaxed">{s.intro}</p>
                <Cta d={d} label="View index" />
              </div>
            </div>
            <div className="grid md:col-span-5 md:grid-rows-[1fr_auto]">
              <div className="relative aspect-square overflow-hidden md:aspect-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hero} alt="" className="absolute inset-0 size-full object-cover grayscale" />
              </div>
              <div className="grid grid-cols-3 border-t border-[var(--s-ink)] bg-[var(--s-accent)] text-[var(--s-on-accent)]">
                {[
                  [String(stats.products), "Products"],
                  [stats.rating ? stats.rating.toFixed(1) : "New", "Rating"],
                  [String(stats.orders), "Orders"],
                ].map(([v, l], i) => (
                  <div key={l} className={cn("p-4 sm:p-5", i < 2 && "border-r border-current/30")}>
                    <p className="text-3xl font-bold tabular-nums">{v}</p>
                    <p className="text-[11px] uppercase tracking-[0.18em] opacity-80">{l}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      );

    case "blob":
      return (
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -left-24 top-10 size-72 rounded-full bg-[var(--s-soft)] blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -right-20 bottom-0 size-96 rounded-full bg-[var(--s-accent)] opacity-20 blur-3xl" />
          <div className={cn(wrap, "relative grid items-center gap-12 py-14 md:grid-cols-[1fr_1.05fr] lg:py-20")}>
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-[var(--s-soft)] px-4 py-1.5 text-[13px] font-semibold text-[var(--s-accent)]">
                <Sparkles className="size-4" /> {s.tagline || "Made with love"}
              </p>
              <h1 className={cn("mt-6 text-5xl leading-[1.02] sm:text-6xl lg:text-7xl", t.headingClass)}>{headline}</h1>
              <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-[var(--s-muted)]">{s.intro}</p>
              <div className="mt-8 flex flex-wrap items-center gap-5">
                <Cta d={d} />
                <span className="flex items-center gap-1.5 text-[14px] text-[var(--s-muted)]">
                  <Truck className="size-4 text-[var(--s-accent)]" /> Free delivery over ₹999
                </span>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-lg">
              <div className="aspect-square overflow-hidden bg-[var(--s-soft)] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.35)] [border-radius:58%_42%_38%_62%/52%_38%_62%_48%]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hero} alt="" className="size-full object-cover" />
              </div>
              <div className="absolute -left-4 top-10 flex items-center gap-2 rounded-2xl bg-[var(--s-bg)] px-4 py-3 shadow-lift sm:-left-10">
                <Star className="size-5 fill-gold text-gold" />
                <span className="text-[14px] font-semibold">{stats.rating ? stats.rating.toFixed(1) : "5.0"} · loved by buyers</span>
              </div>
              <div className="absolute -right-2 bottom-8 size-28 overflow-hidden rounded-full border-4 border-[var(--s-bg)] shadow-lift sm:-right-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p1} alt="" className="size-full object-cover" />
              </div>
            </div>
          </div>
        </section>
      );

    case "brutal":
      return (
        <section className="relative overflow-hidden border-b-[3px] border-[var(--s-ink)]">
          <div className={cn(wrap, "grid items-center gap-10 py-12 md:grid-cols-[1.3fr_1fr] lg:py-16")}>
            <div>
              <p className="inline-block border-2 border-[var(--s-ink)] bg-[var(--s-ink)] px-3 py-1 font-mono text-[12px] uppercase text-[var(--s-bg)]">{s.tagline || "New drop"}</p>
              <h1 className={cn("mt-6 text-[clamp(3rem,9vw,7.5rem)] uppercase leading-[0.88]", t.headingClass)}>
                <span className="bg-[var(--s-accent)] px-2 box-decoration-clone [-webkit-box-decoration-break:clone]">{headline}</span>
              </h1>
              <p className="mt-6 max-w-md font-mono text-[14px] leading-relaxed">{s.intro}</p>
              <div className="mt-8">
                <Cta d={d} label="Shop the drop" />
              </div>
            </div>
            <div className="relative">
              <div className="relative aspect-[4/5] -rotate-2 overflow-hidden border-[3px] border-[var(--s-ink)] shadow-[10px_10px_0_var(--s-ink)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hero} alt="" className="size-full object-cover" />
              </div>
              <div className="s-spin absolute -right-3 -top-6 grid size-28 place-items-center rounded-full border-[3px] border-[var(--s-ink)] bg-[var(--s-accent)] text-center text-[12px] font-black uppercase leading-tight sm:-right-8">
                New
                <br />
                drop ★
              </div>
            </div>
          </div>
          <div className="overflow-hidden border-t-[3px] border-[var(--s-ink)] bg-[var(--s-ink)] py-3 text-[var(--s-bg)]">
            <div className="s-marquee flex w-max gap-10 whitespace-nowrap font-mono text-[14px] uppercase">
              {Array.from({ length: 2 }).flatMap((_, k) =>
                Array.from({ length: 6 }).map((__, i) => (
                  <span key={`${k}-${i}`}>
                    {b.name} ★ {s.tagline || "Limited stock"} ★ Free shipping over ₹999
                  </span>
                )),
              )}
            </div>
          </div>
        </section>
      );

    case "airy":
      return (
        <section className={cn(wrap, "py-16 text-center lg:py-24")}>
          {s.tagline && <p className="text-[13px] uppercase tracking-[0.32em] text-[var(--s-accent)]">{s.tagline}</p>}
          <h1 className={cn("mx-auto mt-6 max-w-4xl text-5xl leading-[1.05] sm:text-6xl lg:text-7xl", t.headingClass)}>{headline}</h1>
          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-[var(--s-muted)]">{s.intro}</p>
          <div className="mt-9">
            <Cta d={d} label="Explore" />
          </div>
          <div className="mx-auto mt-16 grid max-w-5xl grid-cols-3 items-end gap-3 sm:gap-6">
            {[
              [p1, "aspect-[3/4]"],
              [hero, "aspect-[3/5]"],
              [p2, "aspect-[3/4]"],
            ].map(([src, ratio], i) => (
              <div key={i} className={cn("overflow-hidden bg-[var(--s-soft)]", ratio, t.card)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="size-full object-cover" />
              </div>
            ))}
          </div>
        </section>
      );

    case "gallery":
      return (
        <section className="relative isolate">
          <div className="grid h-[88vh] min-h-[520px] grid-cols-2 grid-rows-2 md:grid-cols-4">
            {[hero, p1, p2, p3, p4, p5].slice(0, 6).map((src, i) => (
              <div key={i} className={cn("relative overflow-hidden bg-[var(--s-soft)]", i === 0 && "col-span-2 row-span-2", i > 2 && "hidden md:block")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="absolute inset-0 size-full object-cover transition duration-[2s] hover:scale-105" />
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
          <div className={cn(wrap, "absolute inset-x-0 bottom-0 pb-10 text-white")}>
            {s.tagline && <p className="text-[12px] uppercase tracking-[0.3em] text-white/80">{s.tagline}</p>}
            <h1 className={cn("mt-3 max-w-3xl text-5xl leading-[0.95] sm:text-7xl", t.headingClass)}>{headline}</h1>
            <a href="#shop" className="pointer-events-auto mt-6 inline-flex items-center gap-2 border-b border-white pb-1 text-[14px] font-semibold">
              View the works <ArrowUpRight className="size-4" />
            </a>
          </div>
        </section>
      );
  }
  return null;
}

/* ═══ PRODUCTS ══════════════════════════════════════════════════════════════════════════ */
export function ProductsVariant({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const title = section.title || "Bestsellers";
  const head = (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">
          {d.products.length} {d.products.length === 1 ? "piece" : "pieces"}
        </p>
        <h2 className={cn("text-3xl leading-[1.02] sm:text-5xl", t.headingClass)}>{title}</h2>
      </div>
    </div>
  );
  const card = (variant: "minimal" | "row" | "index" | "overlay", p: StoreData["products"][number], i: number, tall = false) => (
    <StoreProductCard key={p.id} p={p} slug={d.store.slug} card={t.card} pill={t.pill} variant={variant} index={i} tall={tall} />
  );

  if (t.productLayout === "bleed")
    return (
      <section id="shop" className="scroll-mt-24 py-16">
        <div className={wrap}>{head}</div>
        <div className="grid grid-cols-2 gap-px bg-[var(--s-line)] md:grid-cols-3 xl:grid-cols-4">{d.products.map((p, i) => card("overlay", p, i, i % 3 === 0))}</div>
      </section>
    );

  return (
    <section id="shop" className={cn(wrap, "scroll-mt-24 py-16")}>
      {head}
      {t.productLayout === "list" && <div className="border-b border-[var(--s-line)]">{d.products.slice(0, 12).map((p, i) => card("row", p, i))}</div>}
      {t.productLayout === "index" && <div className="border-b border-[var(--s-ink)]">{d.products.map((p, i) => card("index", p, i))}</div>}
      {t.productLayout === "masonry" && <div className="s-masonry columns-2 gap-4 md:columns-3 xl:columns-4 [&>article]:mb-6 [&>article]:break-inside-avoid">{d.products.map((p, i) => card("minimal", p, i, i % 3 !== 1))}</div>}
      {t.productLayout === "carousel" && (
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {d.products.map((p, i) => (
            <div key={p.id} className="w-[72%] shrink-0 snap-start sm:w-[42%] lg:w-[26%]">
              {card("minimal", p, i)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ═══ STORY ═════════════════════════════════════════════════════════════════════════════ */
export function StoryVariant({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const b = d.store.business;
  const text = b.description || d.store.settings.intro;
  if (t.storyStyle === "quote")
    return (
      <section id="story" className={cn(wrap, "scroll-mt-24 py-16 text-center")}>
        <Quote className="mx-auto size-10 text-[var(--s-accent)]" />
        <p className={cn("mx-auto mt-6 max-w-4xl text-3xl leading-[1.2] sm:text-5xl", t.headingClass)}>{text}</p>
        <p className="mt-8 text-[13px] uppercase tracking-[0.24em] text-[var(--s-muted)]">
          — {b.owner}, founder of {b.name}
        </p>
      </section>
    );
  const since = b.since ? new Date(b.since).getFullYear() : new Date().getFullYear();
  return (
    <section id="story" className={cn(wrap, "scroll-mt-24 py-16")}>
      <div className="grid gap-10 md:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{section.title || "Our story"}</p>
          <h2 className={cn("text-3xl leading-[1.05] sm:text-5xl", t.headingClass)}>{d.store.settings.tagline || `Why ${b.name}`}</h2>
        </div>
        <p className="text-[17px] leading-relaxed text-[var(--s-muted)]">{text}</p>
      </div>
      <div className="mt-12 grid grid-cols-2 border-y border-[var(--s-line)] md:grid-cols-4">
        {[
          [String(d.stats.products), "Products"],
          [String(d.stats.orders), "Orders delivered"],
          [d.stats.rating ? d.stats.rating.toFixed(1) : "New", "Average rating"],
          [String(since), "Since"],
        ].map(([v, l], i) => (
          <div key={l} className={cn("py-8 pr-4", i % 2 === 0 && "border-r border-[var(--s-line)] md:border-r", i === 1 && "md:border-r", i > 0 && "pl-4 md:pl-8")}>
            <p className={cn("text-4xl tabular-nums sm:text-6xl", t.headingClass)}>{v}</p>
            <p className="mt-2 text-[12px] uppercase tracking-[0.18em] text-[var(--s-muted)]">{l}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ═══ TESTIMONIALS ══════════════════════════════════════════════════════════════════════ */
function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={cn("size-4", i < Math.round(n) ? "fill-gold text-gold" : "text-[var(--s-line)]")} />
      ))}
    </span>
  );
}

export function TestimonialsVariant({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  if (!d.reviews.length) return null;
  const [top, ...rest] = d.reviews;
  if (t.testimonialStyle === "spotlight")
    return (
      <section id="reviews" className="scroll-mt-24 bg-[var(--s-soft)] py-16">
        <div className={cn(wrap, "grid gap-12 md:grid-cols-[1.5fr_1fr] md:items-center")}>
          <figure>
            <p className="mb-6 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{section.title || "Loved by customers"}</p>
            <Stars n={top!.rating} />
            <blockquote className={cn("mt-5 text-3xl leading-[1.2] sm:text-4xl", t.headingClass)}>“{top!.review}”</blockquote>
            <figcaption className="mt-6 text-[14px]">
              <span className="font-semibold">{top!.name}</span>
              <span className="text-[var(--s-muted)]"> · bought {top!.product_name}</span>
            </figcaption>
          </figure>
          <ul className="divide-y divide-[var(--s-line)] border-y border-[var(--s-line)]">
            {rest.slice(0, 4).map((r) => (
              <li key={r.id} className="py-4">
                <Stars n={r.rating} />
                <p className="mt-2 line-clamp-2 text-[14px] text-[var(--s-muted)]">“{r.review}”</p>
                <p className="mt-1 text-[13px] font-semibold">{r.name}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  return (
    <section id="reviews" className={cn(wrap, "scroll-mt-24 py-16")}>
      <h2 className={cn("mb-8 text-3xl sm:text-5xl", t.headingClass)}>{section.title || "Loved by customers"}</h2>
      <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
        {d.reviews.map((r) => (
          <figure key={r.id} className={cn("s-card mb-4 break-inside-avoid border border-[var(--s-line)] bg-[var(--s-bg)] p-5", t.card)}>
            <Stars n={r.rating} />
            {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
            <blockquote className="mt-1 text-[15px] leading-relaxed text-[var(--s-muted)]">{r.review}</blockquote>
            <figcaption className="mt-4 flex items-center gap-1.5 text-[13px]">
              <span className="font-semibold">{r.name}</span>
              <BadgeCheck className="size-3.5 text-[var(--s-accent)]" />
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/* ═══ FAQ (two columns) ═════════════════════════════════════════════════════════════════ */
export function FaqColumns({ d, section, items }: { d: StoreData; section: StorefrontSection; items: [string, string][] }) {
  const t = d.store.theme;
  return (
    <section id="faq" className={cn(wrap, "scroll-mt-24 py-16")}>
      <h2 className={cn("mb-10 text-3xl sm:text-5xl", t.headingClass)}>{section.title || "Questions"}</h2>
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
        {items.map(([q, a], i) => (
          <div key={q} className="border-t border-[var(--s-ink)] pt-5">
            <p className="font-mono text-[12px] text-[var(--s-muted)]">{String(i + 1).padStart(2, "0")}</p>
            <p className="mt-2 text-[18px] font-semibold">{q}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-[var(--s-muted)]">{a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ═══ CONTACT ═══════════════════════════════════════════════════════════════════════════ */
export function ContactVariant({ d, section }: { d: StoreData; section: StorefrontSection }) {
  const t = d.store.theme;
  const c = d.store.settings.contact;
  const wa = waLink(c.whatsapp ?? c.phone);
  const lines = [
    c.phone && { icon: Phone, label: "Call", value: c.phone, href: `tel:${c.phone.replace(/\s/g, "")}` },
    wa && { icon: MessageCircle, label: "WhatsApp", value: "Chat with us", href: wa },
    c.email && { icon: Mail, label: "Email", value: c.email, href: `mailto:${c.email}` },
    c.instagram && { icon: AtSign, label: "Instagram", value: c.instagram, href: null },
    c.address && { icon: MapPin, label: "Visit", value: c.address, href: null },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href: string | null }[];

  if (t.contactStyle === "minimal")
    return (
      <section id="contact" className={cn(wrap, "scroll-mt-24 py-16 text-center")}>
        <h2 className={cn("text-4xl sm:text-6xl", t.headingClass)}>{section.title || "Say hello"}</h2>
        <div className="mx-auto mt-10 max-w-2xl divide-y divide-[var(--s-line)] border-y border-[var(--s-line)] text-left">
          {lines.map(({ label, value, href }) => (
            <div key={label} className="flex items-baseline justify-between gap-6 py-4">
              <span className="text-[12px] uppercase tracking-[0.2em] text-[var(--s-muted)]">{label}</span>
              {href ? (
                <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="text-right text-[17px] underline-offset-4 hover:underline">
                  {value}
                </a>
              ) : (
                <span className="text-right text-[17px]">{value}</span>
              )}
            </div>
          ))}
        </div>
        <StoreChat className="mt-8 flex flex-wrap justify-center gap-3" ownerId={d.store.ownerId} name={d.store.business.name} showUrgent={d.store.urgentOk} />
      </section>
    );
  return (
    <section id="contact" className={cn(wrap, "scroll-mt-24 py-16")}>
      <div className={cn("grid overflow-hidden md:grid-cols-2", t.card)}>
        <div className="bg-[var(--s-accent)] p-8 text-[var(--s-on-accent)] sm:p-12">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] opacity-80">Contact</p>
          <h2 className={cn("mt-3 text-4xl leading-[1.02] sm:text-5xl", t.headingClass)}>{section.title || "Let's talk"}</h2>
          <p className="mt-4 max-w-sm text-[15px] opacity-85">Questions, bulk orders or a custom piece — we usually reply within a few hours.</p>
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[var(--s-on-accent)] px-6 text-[14px] font-semibold text-[var(--s-accent)]">
              <MessageCircle className="size-4" /> WhatsApp us
            </a>
          )}
        </div>
        <div className="space-y-5 border border-[var(--s-line)] bg-[var(--s-soft)] p-8 sm:p-12 md:border-l-0">
          {lines.map(({ icon: Icon, label, value, href }) => (
            <div key={label} className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--s-bg)] text-[var(--s-accent)]">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] uppercase tracking-[0.16em] text-[var(--s-muted)]">{label}</p>
                {href ? (
                  <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="block break-words text-[16px] font-semibold hover:text-[var(--s-accent)]">
                    {value}
                  </a>
                ) : (
                  <p className="break-words text-[16px] font-semibold">{value}</p>
                )}
              </div>
            </div>
          ))}
          <StoreChat ownerId={d.store.ownerId} name={d.store.business.name} showUrgent={d.store.urgentOk} />
          <p className="text-[13px] text-[var(--s-muted)]">Open Mon–Sat, 10 am – 8 pm</p>
        </div>
      </div>
    </section>
  );
}
