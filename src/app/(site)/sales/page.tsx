import { BadgePercent, CalendarDays } from "lucide-react";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import type { ProductCardData } from "@/features/catalog/queries";
import { saleShowcase } from "@/features/sales/queries";
import { saleIsLive } from "@/features/sales/types";
import { formatDate } from "@/lib/format";
import { resolveImage } from "@/lib/media";

export const metadata = { title: "Sales", description: "Live and upcoming sales on Sky Brand." };
export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const sales = await saleShowcase();
  return (
    <div className="wrap py-8 sm:py-12">
      <p className="eyebrow text-brand">Sales</p>
      <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">The best prices, <span className="font-serif italic font-normal">on the calendar</span></h1>
      <p className="mt-2 max-w-xl text-[15px] text-muted">Mark the dates. Every sale below is open to shoppers on its start day — approved products are already lined up.</p>

      {sales.length === 0 && <p className="mt-10 rounded-3xl border border-dashed border-line bg-white p-12 text-center text-muted">No sales are scheduled right now. Check back soon.</p>}

      <div className="mt-8 space-y-12">
        {sales.map(({ sale, products }) => {
          const live = saleIsLive(sale);
          return (
            <section key={sale.id} aria-labelledby={`sale-${sale.id}`}>
              <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
                {sale.banner_image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={resolveImage(sale.banner_image)} alt="" className="absolute inset-0 size-full object-cover opacity-35" />
                )}
                <div className="relative">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${live ? "bg-ok text-white" : "bg-white/15"}`}><BadgePercent className="size-3.5" /> {live ? "Live now" : "Coming soon"}</span>
                  <h2 id={`sale-${sale.id}`} className="mt-3 font-display text-2xl font-bold sm:text-3xl">{sale.name}</h2>
                  {sale.tagline && <p className="mt-1 text-white/75">{sale.tagline}</p>}
                  <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-white/75"><CalendarDays className="size-4" /> {formatDate(sale.starts_at, { day: "numeric", month: "short" })} – {formatDate(sale.ends_at, { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
              </div>
              {products.length === 0 ? (
                <p className="mt-4 text-[14px] text-muted">Products are being lined up — check back closer to the start.</p>
              ) : (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
                  {products.map((p) => (
                    <ProductCard
                      key={p.id}
                      p={{ id: p.id, name: p.name, headline: null, price: p.sale_price, reg_price: p.reg_price && Number(p.reg_price) > Number(p.price) ? p.reg_price : p.price, image_path: p.image_path, rating: "0", review_count: 0, total_views: 0, stock: "1", category_id: null, category_name: null, eb_vendor_id: null, seller_name: "", seller_slug: null, is_trending: 0, is_featured: 0, is_spotlight: 0, delivery_free: 0, tags: "", pack_name: "" } satisfies ProductCardData}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
