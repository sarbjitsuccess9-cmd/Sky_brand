import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { getCategory, listProducts } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { ShopListing } from "@/features/shop/components/Listing";
import { Img } from "@/components/ui/Bits";
import { Carousel } from "@/components/ui/Interactive";
import { idSlug, parseIdSlug } from "@/lib/format";
import { shopHref, SORTS, type ShopParams } from "@/features/shop/params";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<ShopParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCategory(parseIdSlug((await params).slug));
  return { title: c ? c.name : "Category", description: c?.description };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await getCategory(parseIdSlug(slug));
  if (!cat) notFound();
  const base = `/shop/category/${idSlug(cat.id, cat.name)}`;
  const top = await listProducts({ categoryId: cat.id, sort: "rating", limit: 10 });

  return (
    <>
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative overflow-hidden rounded-3xl bg-night text-white">
          <Img src={cat.image ?? ""} alt="" className="absolute inset-0 size-full animate-pan opacity-60" loading="eager" />
          <div className="absolute inset-0 bg-gradient-to-r from-night via-night/80 to-night/10" />
          <div className="relative grid gap-6 p-6 sm:p-10 lg:grid-cols-[1.2fr_1fr] lg:items-end">
            <div>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[12px] text-white/55">
                <Link href="/" className="hover:text-white">Home</Link>
                <ChevronRight className="size-3" />
                <Link href="/shop" className="hover:text-white">Shop</Link>
                <ChevronRight className="size-3" />
                <span className="text-white">{cat.name}</span>
              </nav>
              <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1] tracking-[-0.035em] sm:text-6xl">{cat.name}</h1>
              <p className="mt-3 max-w-lg text-[15px] text-white/70">{cat.description}</p>
              <div className="mt-5 flex flex-wrap gap-2 text-[12px]">
                {[
                  [<Sparkles key="a" className="size-3.5" />, `${cat.product_count} products`],
                  [<ShieldCheck key="b" className="size-3.5" />, "Verified sellers"],
                  [<Truck key="c" className="size-3.5" />, "Free delivery over ₹999"],
                ].map(([icon, label]) => (
                  <span key={String(label)} className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5">{icon}{label}</span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              {SORTS.slice(0, 4).map((s) => (
                <Link
                  key={s.value}
                  href={shopHref(base, sp, { sort: s.value === "popular" ? undefined : s.value })}
                  className={cn(
                    "rounded-full px-4 py-2 text-[13px] font-semibold transition",
                    (sp.sort ?? "popular") === s.value ? "bg-white text-ink" : "glass text-white hover:bg-white/20",
                  )}
                >
                  {s.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {top.length >= 4 && !sp.page && (
        <section className="wrap pt-8">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight">Top rated in {cat.name}</h2>
          </div>
          <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5" gap="gap-3 sm:gap-4">
            {top.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </Carousel>
        </section>
      )}

      <div className="wrap py-8">
        <ShopListing base={base} params={sp} fixed={{ categoryId: cat.id }} lockCategory />
      </div>
    </>
  );
}
