import Link from "next/link";
import { ArrowUpRight, Check, Flame, Rocket } from "lucide-react";
import { Countdown } from "@/components/ui/Interactive";
import { Img, Price } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import { discountPercent, idSlug } from "@/lib/format";
import type { ProductCardData } from "@/features/catalog/queries";

/** Two stacked cards beside the hero: deal of the day + start-your-business. */
export function HeroAside({ deal }: { deal: ProductCardData | null }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:h-[540px] lg:grid-cols-1 lg:grid-rows-2">
      {deal && (
        <Link
          href={`/shop/p/${idSlug(deal.id, deal.name)}`}
          className="group relative flex min-h-0 flex-wrap overflow-hidden rounded-3xl border border-line bg-white p-4 transition-all duration-500 hover:-translate-y-1 hover:shadow-lift lg:flex-col lg:flex-nowrap"
        >
          <div className="mb-3 flex w-full items-center justify-between gap-2 lg:mb-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-sale/10 px-2.5 py-1 text-[11px] font-bold text-sale">
              <Flame className="size-3.5" /> Deal of the day
            </span>
            <span className="rounded-md bg-sale px-2 py-0.5 text-[11px] font-bold text-white">-{discountPercent(deal.price, deal.reg_price)}%</span>
          </div>
          <div className="relative hidden min-h-0 w-full flex-1 overflow-hidden rounded-2xl bg-mist lg:block">
            <Img src={deal.image_path} alt={deal.name} className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110" />
          </div>
          <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-mist lg:hidden">
            <Img src={deal.image_path} alt={deal.name} className="size-full" />
          </div>
          <div className="min-w-0 flex-1 pl-3 lg:flex-none lg:pl-0 lg:pt-2">
            <p className="truncate text-[11px] font-medium uppercase tracking-wider text-faint">{deal.seller_name}</p>
            <p className="line-clamp-1 text-[15px] font-semibold">{deal.name}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <Price price={deal.price} regular={deal.reg_price} size="sm" className="[&>span:last-child]:hidden" />
              <Countdown className="scale-[0.72] origin-right" />
            </div>
          </div>
        </Link>
      )}
      <Link href="/start" className="group relative flex min-h-0 flex-col justify-between overflow-hidden rounded-3xl bg-night p-5 text-white transition-all duration-500 hover:-translate-y-1 hover:shadow-glow">
        <Img src={media.wizard.launch} alt="" className="absolute inset-0 size-full opacity-50 transition-transform duration-700 group-hover:scale-110" />
        <div className="absolute inset-0 bg-gradient-to-br from-brand/80 via-night/70 to-night" />
        <div className="relative flex items-start justify-between">
          <span className="grid size-10 place-items-center rounded-2xl bg-white/15 backdrop-blur"><Rocket className="size-5" /></span>
          <ArrowUpRight className="size-5 transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1" />
        </div>
        <div className="relative mt-4">
          <p className="eyebrow text-glow">YOU · Business Engine</p>
          <p className="mt-1 font-display text-2xl font-bold leading-tight">
            Turn your idea into a <span className="font-serif font-normal italic">business</span>
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-white/75">
            {["Brand & logo", "GST & documents", "Storefront", "First orders"].map((t) => (
              <li key={t} className="flex items-center gap-1.5"><Check className="size-3.5 text-glow" /> {t}</li>
            ))}
          </ul>
          <p className="mt-3 inline-flex rounded-full bg-white px-3 py-1 text-[12px] font-bold text-ink">3 months free · no card</p>
        </div>
      </Link>
    </div>
  );
}
