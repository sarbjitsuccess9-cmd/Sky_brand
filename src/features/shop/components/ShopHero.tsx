import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

/** Dark band at the top of /shop: breadcrumb, title, and three promo tiles. */
export function ShopHero({ title, accent, subtitle, crumbs = [] }: { title: string; accent?: string; subtitle?: string; crumbs?: { href: string; label: string }[] }) {
  const tiles = [
    { href: "/shop/deals", img: media.hero.shopping, kicker: "Rush hour", label: "Up to 52% off today" },
    { href: "/shop?b2b=1", img: media.banner.b2bWarehouse, kicker: "B2B & bulk", label: "Factory prices, GST invoice" },
    { href: "/start", img: media.banner.privateLabel, kicker: "Sell on Sky", label: "Your product on this shelf" },
  ];
  return (
    <section className="wrap pt-4 sm:pt-6">
      <div className="relative overflow-hidden rounded-3xl bg-night text-white">
        <div className="grid-lines absolute inset-0 opacity-50" />
        <div className="absolute -left-24 -top-24 size-80 rounded-full bg-brand/30 blur-[100px]" />
        <div className="absolute -bottom-32 right-1/3 size-80 rounded-full bg-glow/15 blur-[100px]" />
        <div className="relative grid gap-6 p-5 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[12px] text-white/50">
              <Link href="/" className="hover:text-white">Home</Link>
              <ChevronRight className="size-3" />
              <Link href="/shop" className="hover:text-white">Shop</Link>
              {crumbs.map((c) => (
                <span key={c.href} className="flex items-center gap-1">
                  <ChevronRight className="size-3" />
                  <Link href={c.href} className="hover:text-white">{c.label}</Link>
                </span>
              ))}
            </nav>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-5xl">
              {title} {accent && <span className="font-serif font-normal italic tracking-normal text-gradient">{accent}</span>}
            </h1>
            {subtitle && <p className="mt-2 max-w-xl text-[15px] text-white/65">{subtitle}</p>}
          </div>
          <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            {tiles.map((t) => (
              <Link key={t.href} href={t.href} className="group relative h-28 w-48 shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10 sm:h-32 sm:w-56">
                <Img src={t.img} alt="" className="absolute inset-0 size-full transition duration-700 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
                <div className="absolute inset-x-3 bottom-3">
                  <p className="eyebrow text-glow">{t.kicker}</p>
                  <p className="flex items-center justify-between gap-2 text-[13px] font-semibold leading-tight">
                    {t.label} <ArrowUpRight className="size-4 shrink-0 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
