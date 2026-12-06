import Link from "next/link";
import { Star } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import type { RankCardData } from "../types";

/** Tile for services (experts), courses and webinars — same look as ProductCard. */
export function RankCard({ c }: { c: RankCardData }) {
  return (
    <Link href={c.href} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:border-ink/15 hover:shadow-lift">
      <span className="relative block aspect-[4/3] overflow-hidden bg-mist">
        <Img src={c.image} alt={c.title} className="size-full transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
      </span>
      <span className="flex flex-1 flex-col gap-1 p-3.5">
        <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-ink">{c.title}</span>
        <span className="line-clamp-1 text-[12px] text-muted">{c.subtitle}</span>
        <span className="mt-auto flex items-center justify-between gap-2 pt-1.5 text-[12px]">
          {c.rating && c.ratingCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-muted"><Star className="size-3.5 fill-gold text-gold" aria-hidden /><b className="text-ink">{c.rating.toFixed(1)}</b>({c.ratingCount})</span>
          ) : (
            <span className="text-faint">New</span>
          )}
          {c.priceLabel && <span className="font-bold text-ink">{c.priceLabel}</span>}
        </span>
      </span>
    </Link>
  );
}
