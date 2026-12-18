import type { Metadata } from "next";
import { AdSlot } from "@/features/ads/components/AdSlot";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, BadgePercent, ChevronRight, Flame, Rocket, ShieldCheck, Sparkles, Star, Store, Truck, Users } from "lucide-react";
import { categoryStats, getCategory, listCategories, listProducts, listSubcategories, topSellersInCategory, topTagsInCategory } from "@/features/catalog/queries";
import { typesForCategory } from "@/features/business/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { CategoryQuickFilters } from "@/features/catalog/components/CategoryQuickFilters";
import { TypeCard } from "@/features/business/components/TypeCard";
import { ShopListing } from "@/features/shop/components/Listing";
import { Img } from "@/components/ui/Bits";
import { Carousel, Countdown } from "@/components/ui/Interactive";
import { idSlug, parseIdSlug } from "@/lib/format";
import { shopHref, SORTS, type ShopParams } from "@/features/shop/params";
import { cn } from "@/lib/utils";
import { buildMetadata, isFilteredListing } from "@/features/seo/metadata";
import { guideFor } from "@/features/seo/categoryGuide";
import { JsonLd, breadcrumbLd, faqLd, itemListLd } from "@/features/seo/jsonld";
import { TieredSections } from "@/features/visibility/components/TieredSections";

type Params = ShopParams & { sub?: string };
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Params> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const c = await getCategory(parseIdSlug((await params).slug));
  if (!c) return { title: "Category", robots: { index: false } };
  // Filtered / sorted / paged views duplicate the clean category page: noindex them; the canonical is always the clean URL.
  const filtered = isFilteredListing((await searchParams) as Record<string, string>, []);
  return buildMetadata({
    title: `Buy ${c.name} online in India: prices, sellers and guide`,
    description: `${c.description ? c.description.replace(/\.$/, "") + ". " : ""}Browse ${c.name.toLowerCase()} from verified Sky Brand sellers, with a buying guide and clear delivery and return terms.`,
    path: `/shop/category/${idSlug(c.id, c.name)}`, image: c.image || undefined, kicker: "Shop", noindex: filtered,
  });
}

// /shop/category/[id-slug] — magazine-style category: hero, sub-categories, deals, trending, sellers, businesses to start, full listing.
export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await getCategory(parseIdSlug(slug));
  if (!cat) notFound();
  const base = `/shop/category/${idSlug(cat.id, cat.name)}`;
  const subId = Number(sp.sub) > 0 ? Number(sp.sub) : undefined;
  const firstPage = !sp.page && !sp.q && !subId;

  const [stats, subs, top, deals, trending, sellers, types, categories] = await Promise.all([
    categoryStats(cat.id),
    listSubcategories(cat.id),
    listProducts({ categoryId: cat.id, sort: "rating", limit: 12 }),
    listProducts({ categoryId: cat.id, flag: "deals", limit: 12 }),
    listProducts({ categoryId: cat.id, flag: "trending", limit: 12 }),
    topSellersInCategory(cat.id, 8),
    typesForCategory(cat.id, cat.name, 5),
    listCategories(),
  ]);
  const tags = subs.length ? [] : await topTagsInCategory(cat.id);
  const mosaic = [...top, ...trending].filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i).slice(0, 3);
  const others = categories.filter((c) => c.id !== cat.id);
  const guide = guideFor(cat.name, cat.description);
  const listed = [...top, ...trending].filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i).slice(0, 12);

  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }, { name: cat.name, path: base }]),
        listed.length ? itemListLd(`${cat.name} on Sky Brand`, listed.map((p) => ({ name: p.name, path: `/shop/p/${idSlug(p.id, p.name)}` }))) : null,
        faqLd(guide.faqs.map((f) => ({ q: f.q, a: f.a }))),
      ].filter(Boolean) as Record<string, unknown>[]} />
      {/* Hero */}
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night text-white">
          <Img src={cat.image ?? ""} alt="" className="absolute inset-0 -z-20 size-full animate-pan opacity-60" loading="eager" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-night via-night/85 to-night/20" />
          <div className="grid gap-6 p-6 sm:p-10 lg:grid-cols-[1.25fr_1fr] lg:items-center">
            <div>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[12px] text-white/55">
                <Link href="/" className="hover:text-white">Home</Link>
                <ChevronRight className="size-3" />
                <Link href="/shop" className="hover:text-white">Shop</Link>
                <ChevronRight className="size-3" />
                <span className="text-white">{cat.name}</span>
              </nav>
              <h1 className="mt-4 font-display text-4xl font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-6xl">{cat.name}</h1>
              <p className="mt-3 max-w-lg text-[15px] text-white/70">{cat.description}</p>
              <div className="mt-5 grid max-w-lg grid-cols-4 gap-2">
                {[
                  [Sparkles, stats.products, "products"],
                  [Users, stats.sellers, "sellers"],
                  [BadgePercent, stats.deals, "on deal"],
                  [Star, stats.rating ? stats.rating.toFixed(1) : "New", "avg rating"],
                ].map(([Icon, v, l]) => {
                  const I = Icon as typeof Star;
                  return (
                    <div key={String(l)} className="glass rounded-2xl p-3">
                      <I className="size-4 text-glow" />
                      <p className="mt-1 font-display text-xl font-bold leading-none">{String(v)}</p>
                      <p className="text-[11px] text-white/55">{l as string}</p>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {SORTS.slice(0, 4).map((s) => (
                  <Link
                    key={s.value}
                    href={shopHref(base, sp, { sort: s.value === "ranked" ? undefined : s.value })}
                    className={cn("rounded-full px-4 py-2 text-[13px] font-semibold transition", (sp.sort ?? "ranked") === s.value ? "bg-white text-ink" : "glass text-white hover:bg-white/20")}
                  >
                    {s.label}
                  </Link>
                ))}
              </div>
            </div>
            {mosaic.length === 3 && (
              <div className="hidden grid-cols-2 gap-3 lg:grid">
                {mosaic.map((p, i) => (
                  <Link key={p.id} href={`/shop/p/${idSlug(p.id, p.name)}`} className={cn("group relative overflow-hidden rounded-2xl bg-white/10", i === 0 ? "row-span-2 aspect-[3/4]" : "aspect-square")}>
                    <Img src={p.image_path} alt={p.name} className="absolute inset-0 size-full transition duration-700 group-hover:scale-110" />
                    <span className="absolute inset-x-2 bottom-2 truncate rounded-full bg-black/55 px-3 py-1 text-[12px] font-semibold backdrop-blur">{p.name}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sub-categories / popular tags */}
      {(subs.length > 0 || tags.length > 0) && (
        <nav className="wrap no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1" aria-label={subs.length ? "Sub-categories" : "Popular searches"}>
          <Link href={shopHref(base, sp, { sub: undefined, q: undefined } as Partial<Record<keyof ShopParams, undefined>>)} className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", !subId && !sp.q ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
            All {cat.name}
          </Link>
          {subs.map((s) => (
            <Link key={s.id} href={`${base}?sub=${s.id}`} className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition", subId === s.id ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
              {s.name} <span className="font-mono text-[11px] opacity-60">{s.product_count}</span>
            </Link>
          ))}
          {tags.map((t) => (
            <Link key={t} href={`${base}?q=${encodeURIComponent(t)}`} className={cn("shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold capitalize transition", sp.q === t ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>
              {t}
            </Link>
          ))}
        </nav>
      )}

      {/* Trust strip */}
      <section className="wrap mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [ShieldCheck, "Verified sellers", "KYC-checked businesses"],
          [Truck, "Tracked delivery", "Free over ₹999"],
          [BadgePercent, "Fair prices", "Live price & stock"],
          [Store, "Buy direct", "From founders' stores"],
        ].map(([Icon, t, b]) => {
          const I = Icon as typeof Truck;
          return (
            <div key={String(t)} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
              <I className="size-5 shrink-0 text-brand" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold">{t as string}</span>
                <span className="block truncate text-[12px] text-muted">{b as string}</span>
              </span>
            </div>
          );
        })}
      </section>

      {/* Highlighted → most viewed → top sellers → new sellers (same policy as home and search) */}
      {firstPage && (
        <section className="wrap mt-10">
          <TieredSections kind="product" category={cat.id} limit={6} compact />
        </section>
      )}

      {firstPage && deals.length >= 2 && (
        <section className="wrap pt-8">
          <div className="rounded-3xl bg-gradient-to-br from-sale/10 via-white to-gold/10 p-4 ring-1 ring-line sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-sale">Rush hour</p>
                <h2 className="font-display text-2xl font-bold tracking-tight">Deals in {cat.name}</h2>
              </div>
              <div className="flex items-center gap-3">
                <Countdown className="text-[13px]" />
                <Link href={`${base}?deals=1`} className="text-[13px] font-semibold text-brand hover:underline">All deals</Link>
              </div>
            </div>
            <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/6" gap="gap-3 sm:gap-4">
              {deals.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </Carousel>
          </div>
        </section>
      )}

      {firstPage && (trending.length >= 4 ? trending : top).length >= 4 && (
        <section className="wrap pt-8">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
              <Flame className="size-6 text-sale" /> {trending.length >= 4 ? "Trending now" : `Top rated in ${cat.name}`}
            </h2>
          </div>
          <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/6" gap="gap-3 sm:gap-4">
            {(trending.length >= 4 ? trending : top).map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </Carousel>
        </section>
      )}

      {firstPage && sellers.length > 0 && (
        <section className="wrap pt-10">
          <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">Top stores in {cat.name}</h2>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {sellers.map((s) => {
              const inner = (
                <>
                  <div className="relative h-28 overflow-hidden bg-mist">
                    <Img src={s.banner} alt="" className="size-full transition duration-700 group-hover:scale-110" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                  </div>
                  <div className="flex items-center gap-3 p-3">
                    <Img src={s.logo ?? s.banner} alt="" className="-mt-9 size-14 rounded-2xl border-4 border-white bg-white shadow-card" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.name}</p>
                      <p className="truncate text-[12px] text-muted">
                        {s.products} products{s.city ? ` · ${s.city}` : ""}{s.rating ? ` · ★ ${s.rating.toFixed(1)}` : ""}
                      </p>
                    </div>
                    <ArrowRight className="size-4 text-faint transition group-hover:translate-x-1 group-hover:text-ink" />
                  </div>
                </>
              );
              const cls = "group w-[78%] shrink-0 snap-start overflow-hidden rounded-2xl border border-line bg-white transition hover:-translate-y-1 hover:shadow-lift sm:w-auto";
              return s.slug ? (
                <Link key={s.id} href={`/store/${s.slug}`} className={cls}>{inner}</Link>
              ) : (
                <div key={s.id} className={cls}>{inner}</div>
              );
            })}
          </div>
        </section>
      )}

      {/* Listing */}
      <div className="wrap pt-10" id="all">
        <AdSlot slot="category_top" categoryId={cat.id} className="mb-6" />
        <Suspense>
          <CategoryQuickFilters maxPrice={stats.maxPrice} className="mb-6" />
        </Suspense>
        <ShopListing base={base} params={sp} fixed={{ categoryId: cat.id, subId }} lockCategory />
      </div>

      {/* Guide: unique, useful text for every category (also what search engines read) */}
      {!sp.page && !sp.q && !subId && (
        <section className="wrap pb-4" aria-labelledby="cat-guide">
          <div className="grid gap-6 rounded-3xl border border-line bg-white p-6 sm:p-8 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h2 id="cat-guide" className="font-display text-2xl font-bold tracking-tight">Buying guide: {cat.name}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/85">{guide.intro}</p>
              <h3 className="mt-5 font-display text-lg font-bold">What to check before you buy</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink/85 marker:text-brand">{guide.lookFor.map((l) => <li key={l}>{l}</li>)}</ul>
              <p className="mt-5 rounded-xl bg-brand-50 p-4 text-[14px] leading-relaxed"><b>Selling in {cat.name}?</b> {guide.sellerTip} <Link href="/pricing" className="font-semibold text-brand hover:underline">See plans</Link></p>
            </div>
            <div>
              <h3 className="font-display text-lg font-bold">Questions people ask</h3>
              <div className="mt-3 divide-y divide-line">{guide.faqs.map((f) => <details key={f.q} className="group py-3"><summary className="cursor-pointer list-none text-[14.5px] font-semibold">{f.q}</summary><p className="mt-2 text-[14px] leading-relaxed text-ink/80">{f.a}</p></details>)}</div>
            </div>
          </div>
        </section>
      )}

      {/* Start selling */}
      <section className="wrap py-12">
        <div className="relative isolate overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-10">
          <div className="grid-lines-dark absolute inset-0 -z-10 opacity-40" />
          <div className="absolute -right-24 -top-24 -z-10 size-96 rounded-full bg-brand/40 blur-[120px]" />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow text-glow">Sell in {cat.name}</p>
              <h2 className="mt-2 max-w-xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                Your products could be <span className="font-serif font-normal italic text-gradient">on this shelf.</span>
              </h2>
              <p className="mt-2 max-w-lg text-[15px] text-white/65">Open a store, list your first product and reach {stats.products ? "the buyers browsing this page" : "buyers across India"} — free for your first months.</p>
            </div>
            <Link href="/start" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition hover:bg-glow">
              <Rocket className="size-4" /> Start selling in {cat.name}
            </Link>
          </div>
          {types.length > 0 && (
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {types.map((t) => (
                <TypeCard key={t.slug} t={t} dense className="h-full border-white/10 text-ink" />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Other categories */}
      {others.length > 0 && (
        <section className="wrap pb-14">
          <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">Keep exploring</h2>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {others.map((c) => (
              <Link key={c.id} href={`/shop/category/${idSlug(c.id, c.name)}`} className="group relative h-36 w-40 shrink-0 snap-start overflow-hidden rounded-2xl text-white sm:w-48">
                <Img src={c.image ?? ""} alt="" className="absolute inset-0 size-full transition duration-700 group-hover:scale-110" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <span className="absolute inset-x-3 bottom-3 font-display text-[15px] font-bold leading-tight">
                  {c.name}
                  <span className="block font-mono text-[11px] font-normal text-white/70">{c.product_count} products</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
