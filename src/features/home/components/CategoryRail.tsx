import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { idSlug } from "@/lib/format";
import type { Category } from "@/features/catalog/queries";

/** Image tiles for every marketplace category — horizontal swipe on phones, two dense rows on desktop. */
export function CategoryRail({ categories }: { categories: Category[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-9 lg:overflow-visible lg:px-0">
      {categories.map((c) => (
        <Link key={c.id} href={`/shop/category/${idSlug(c.id, c.name)}`} className="group w-[104px] shrink-0 snap-start lg:w-auto">
          <span className="relative block aspect-square overflow-hidden rounded-2xl bg-mist ring-1 ring-line transition-all duration-500 group-hover:-translate-y-1 group-hover:shadow-lift group-hover:ring-brand/40">
            <Img src={c.image ?? ""} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
            <span className="absolute inset-x-2 bottom-2 translate-y-2 rounded-full bg-white/90 py-0.5 text-center text-[10px] font-semibold text-ink opacity-0 backdrop-blur transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
              {c.product_count} items
            </span>
          </span>
          <span className="mt-2 block text-center text-[12.5px] font-semibold leading-tight text-ink/90 group-hover:text-brand">{c.name}</span>
        </Link>
      ))}
      <Link href="/shop" className="group w-[104px] shrink-0 snap-start lg:w-auto">
        <span className="grid aspect-square place-items-center rounded-2xl bg-ink text-white transition-all duration-500 group-hover:-translate-y-1 group-hover:bg-brand group-hover:shadow-glow">
          <LayoutGrid className="size-7 transition-transform duration-500 group-hover:rotate-90" />
        </span>
        <span className="mt-2 block text-center text-[12.5px] font-semibold">All categories</span>
      </Link>
    </div>
  );
}
