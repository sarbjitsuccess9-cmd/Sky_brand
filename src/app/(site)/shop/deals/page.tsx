import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { Flame, Timer, Zap } from "lucide-react";
import { listProducts } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { dealStats } from "@/features/shop/queries";
import { ShopListing } from "@/features/shop/components/Listing";
import { Countdown, Carousel } from "@/components/ui/Interactive";
import { Img } from "@/components/ui/Bits";
import { Marquee } from "@/components/motion/Motion";
import { media } from "@/lib/media";
import { idSlug, discountPercent, formatINR } from "@/lib/format";
import type { ShopParams } from "@/features/shop/params";

export const metadata: Metadata = buildMetadata({ title: "Rush hour deals: today's biggest discounts", description: "Today's biggest discounts across Sky Brand, from fashion to electronics and home, with live prices and stock. Deals refresh daily and end at midnight.", path: "/shop/deals", kicker: "Deals" });

export default async function DealsPage({ searchParams }: { searchParams: Promise<ShopParams> }) {
  const sp = await searchParams;
  const [stats, top, under] = await Promise.all([dealStats(), listProducts({ flag: "deals", sort: "discount", limit: 3 }), listProducts({ flag: "deals", maxPrice: 1000, sort: "discount", limit: 10 })]);
  const hero = top[0];

  return (
    <>
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative overflow-hidden rounded-3xl bg-ink text-white">
          <div className="absolute -left-32 top-0 size-[480px] rounded-full bg-sale/25 blur-[120px]" />
          <div className="absolute -right-20 bottom-0 size-[420px] rounded-full bg-gold/15 blur-[120px]" />
          <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
            <div>
              <p className="eyebrow inline-flex items-center gap-2 text-gold"><Flame className="size-4" /> Rush hour · ends tonight</p>
              <h1 className="mt-3 font-display text-4xl font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-6xl">
                Golden-hour prices, <span className="font-serif font-normal italic text-gold">gone by midnight.</span>
              </h1>
              <p className="mt-4 max-w-lg text-[15px] text-white/70">
                {stats.count} hand-picked deals with up to {stats.maxOff}% off. Curated by category editors, shipped by verified sellers.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-5">
                <Countdown dark />
                <span className="inline-flex items-center gap-2 text-[13px] text-white/60"><Timer className="size-4" /> New drops every day at 7 PM</span>
              </div>
            </div>
            {hero && (
              <Link href={`/shop/p/${idSlug(hero.id, hero.name)}`} className="group grid overflow-hidden rounded-3xl bg-white text-ink sm:grid-cols-[1fr_1.1fr]">
                <div className="order-2 flex flex-col justify-between gap-4 p-5 sm:order-1">
                  <div>
                    <span className="rounded-md bg-sale px-2 py-1 text-[11px] font-bold text-white">Deal of the day · -{discountPercent(hero.price, hero.reg_price)}%</span>
                    <p className="mt-3 text-[11px] uppercase tracking-wider text-faint">{hero.seller_name}</p>
                    <p className="mt-1 font-display text-lg font-bold leading-tight sm:text-xl">{hero.name}</p>
                  </div>
                  <div>
                    <p className="font-display text-2xl font-extrabold">{formatINR(hero.price)}</p>
                    <p className="text-[13px] text-faint line-through">{formatINR(hero.reg_price)}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand">Grab it →</span>
                  </div>
                </div>
                <div className="relative order-1 aspect-[16/10] bg-mist sm:order-2 sm:aspect-square">
                  <Img src={hero.image_path} alt={hero.name} className="absolute inset-0 size-full transition duration-700 group-hover:scale-105" />
                </div>
              </Link>
            )}
          </div>
          <div className="relative border-t border-white/10 bg-white/5 py-3">
            <Marquee speed={30}>
              {["Electronics up to 40% off", "EV & mobility from ₹38,999", "Wellness under ₹999", "Solar kits −44%", "Fashion flash sale", "Home & decor −33%", "Free delivery over ₹999", "Use SKYFIRST for 10% more"].map((t) => (
                <span key={t} className="mx-6 inline-flex items-center gap-2 font-display text-sm font-semibold text-white/80">
                  <Zap className="size-4 text-gold" /> {t}
                </span>
              ))}
            </Marquee>
          </div>
        </div>
      </section>

      {under.length > 3 && !sp.page && (
        <section className="wrap pt-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-sale">Pocket-friendly</p>
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Deals under ₹1,000</h2>
            </div>
            <Link href="/shop?deals=1&max=1000" className="text-sm font-semibold text-brand">View all →</Link>
          </div>
          <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5" gap="gap-3 sm:gap-4">
            {under.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </Carousel>
        </section>
      )}

      <section className="wrap pt-10">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { href: "/shop/category/6-ev-mobility?deals=1", img: media.category.evMobility, t: "EV & mobility", s: "Scooters & e-bikes" },
            { href: "/shop/category/5-electronics-gadgets?deals=1", img: media.category.electronics, t: "Electronics", s: "Audio, phones, laptops" },
            { href: "/shop/category/1-health-wellness?deals=1", img: media.category.healthWellness, t: "Wellness", s: "Supplements & superfoods" },
          ].map((c) => (
            <Link key={c.href} href={c.href} className="group relative h-40 overflow-hidden rounded-2xl bg-night text-white">
              <Img src={c.img} alt="" className="absolute inset-0 size-full opacity-80 transition duration-700 group-hover:scale-110" />
              <div className="absolute inset-0 bg-gradient-to-r from-night/90 to-transparent" />
              <div className="relative flex h-full flex-col justify-end p-5">
                <p className="font-display text-xl font-bold">{c.t}</p>
                <p className="text-[13px] text-white/70">{c.s} · on sale now →</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="wrap py-10">
        <h2 className="mb-5 font-display text-2xl font-bold tracking-tight sm:text-3xl">Every deal, biggest discount first</h2>
        <ShopListing base="/shop/deals" params={{ ...sp, sort: sp.sort ?? "discount" }} fixed={{ flag: "deals" }} />
      </div>
    </>
  );
}
