import Link from "next/link";
import { ArrowUpRight, MapPin, Package, ShoppingBag } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { parseSettings } from "@/features/storefront/types";
import type { StorefrontCard } from "@/features/catalog/queries";

/** "Businesses like yours" — live storefronts built on Sky. */
export function StorefrontFeed({ stores }: { stores: StorefrontCard[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 xl:grid-cols-5">
      {stores.map((s) => {
        const st = parseSettings(s.settings);
        return (
          <Link key={s.subdomain} href={`/store/${s.subdomain}`} className="group w-[78%] shrink-0 snap-start overflow-hidden rounded-3xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:shadow-lift sm:w-[45%] lg:w-auto">
            <span className="relative block aspect-[4/3] overflow-hidden bg-night">
              <Img src={st.heroImage} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
              <span className="absolute inset-0 bg-gradient-to-t from-night/80 to-transparent" />
              <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-ink backdrop-blur">
                <span className="size-1.5 animate-pulse rounded-full bg-ok" /> Live
              </span>
              <span className="absolute bottom-3 left-3 right-3 font-serif text-lg italic leading-tight text-white">{st.tagline}</span>
            </span>
            <span className="flex items-center gap-3 p-4">
              {s.profile_image && <Img src={s.profile_image} alt="" className="size-10 rounded-xl" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.business_name}</span>
                <span className="flex items-center gap-1 text-[12px] text-muted"><MapPin className="size-3" /> {s.business_city}</span>
              </span>
              <ArrowUpRight className="size-5 text-faint transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />
            </span>
            <span className="flex gap-4 border-t border-line px-4 py-3 text-[12px] text-muted">
              <span className="flex items-center gap-1"><Package className="size-3.5" /> {s.product_count} products</span>
              <span className="flex items-center gap-1"><ShoppingBag className="size-3.5" /> {s.order_count} orders</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
