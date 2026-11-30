import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";
import { formatINR, idSlug } from "@/lib/format";
import type { ProductCardData } from "@/features/catalog/queries";

/** NORD-style editorial block: giant word, product on a stone plinth, sand tones, three picks. */
export function EditorialSpotlight({ picks }: { picks: ProductCardData[] }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-sand text-[#1b1712]">
      <div className="grid lg:grid-cols-[1.25fr_1fr]">
        <div className="relative min-h-[420px] overflow-hidden px-6 pt-6 sm:px-10 sm:pt-8">
          <div className="flex items-start justify-between font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#1b1712]/60">
            <span>Design that endures</span>
            <span className="text-right">Collection<br />No. 01 · Est. 2026</span>
          </div>
          <p
            aria-hidden
            className="pointer-events-none relative z-0 mt-2 select-none font-display text-[23vw] font-extrabold leading-[0.78] tracking-[-0.07em] lg:text-[200px] xl:text-[232px]"
          >
            CRAFT
          </p>
          <div className="relative z-10 -mt-[11vw] aspect-[16/10] overflow-hidden rounded-t-2xl [mask-image:linear-gradient(to_bottom,transparent,black_22%)] lg:-mt-[96px]">
            <Img src={media.banner.pedestal} alt="Product on a stone plinth" className="size-full animate-pan" />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-6 border-t border-[#1b1712]/10 p-6 sm:p-10 lg:border-l lg:border-t-0">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#1b1712]/60">New season · editor&apos;s picks</p>
            <h2 className="mt-2 font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-5xl">
              Raw <br />textures
            </h2>
            <p className="mt-3 max-w-sm text-[15px] text-[#1b1712]/70">
              Pieces made by small workshops on Sky — walnut, leather, stone and slow craft you keep for a decade.
            </p>
          </div>
          <div className="space-y-2.5">
            {picks.map((p, k) => (
              <Link
                key={p.id}
                href={`/shop/p/${idSlug(p.id, p.name)}`}
                className="group flex items-center gap-4 rounded-2xl bg-white/50 p-2.5 pr-4 ring-1 ring-[#1b1712]/10 transition-all duration-300 hover:bg-white hover:shadow-card"
              >
                <span className="font-mono text-[11px] text-[#1b1712]/50">0{k + 1}</span>
                <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-[#e4ded3]">
                  <Img src={p.image_path} alt="" className="size-full transition-transform duration-500 group-hover:scale-110" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{p.name}</span>
                  <span className="text-[12px] text-[#1b1712]/60">{p.seller_name}</span>
                </span>
                <span className="font-display text-[15px] font-bold">{formatINR(p.price)}</span>
                <ArrowRight className="size-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
              </Link>
            ))}
          </div>
          <Link href="/shop?sort=rating" className="group inline-flex h-12 w-fit items-center gap-2 bg-[#1b1712] px-6 text-[13px] font-semibold uppercase tracking-wider text-[#efe9df] transition hover:gap-3">
            Shop the collection <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
