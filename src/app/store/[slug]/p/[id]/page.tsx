import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, RotateCcw, ShieldCheck, Star, Truck } from "lucide-react";
import { getProduct, getReviews, listProducts } from "@/features/catalog/queries";
import { loadStore } from "@/features/storefront/load";
import { StoreFrame } from "@/features/storefront/components/StoreFrame";
import { StoreBuyBox, StoreProductCard } from "@/features/storefront/components/StoreClient";
import { storeProductMetadata } from "@/features/seo/storefront";
import { SampleBanner, SampleBuyNote } from "@/features/business/components/SampleNotice";
import { discountPercent, formatINR, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type Params = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const p = await getProduct(Number.parseInt(id, 10) || 0);
  if (p?.is_sample === 1) return { title: `${p.name} (sample)`, robots: { index: false, follow: false } };
  return p ? storeProductMetadata(p) : { robots: { index: false } }; // SEO module: canonical points at /shop/p/<id-slug>
}

// /store/<slug>/p/<id> — a product inside an entrepreneur's storefront.
export default async function StoreProductPage({ params }: Params) {
  const { slug, id } = await params;
  const { store, isOwner, templates } = await loadStore(slug);
  const product = await getProduct(Number.parseInt(id, 10) || 0);
  if (!product || product.eb_vendor_id !== store.ownerId) notFound();
  const sample = store.isSample && product.is_sample === 1;
  if (store.isSample !== (product.is_sample === 1)) notFound();
  const [reviews, more] = await Promise.all([sample ? Promise.resolve([]) : getReviews(product.id, 6), listProducts({ ebVendorId: store.ownerId, limit: 9, sample })]);
  const t = store.theme;
  const off = discountPercent(product.price, product.reg_price);
  const avg = reviews.length ? reviews.reduce((n, r) => n + Number(r.rating), 0) / reviews.length : Number(product.rating) || 0;
  const others = more.filter((p) => p.id !== product.id).slice(0, 4);
  const upper = t.slug === "volt" || t.slug === "bazaar";

  return (
    <StoreFrame store={store} isOwner={isOwner} templates={templates}>
      {sample && <SampleBanner themed />}
      <div className="mx-auto w-full max-w-[1560px] px-4 py-8 sm:px-6 lg:px-8">
        <Link href={`/store/${slug}`} className="inline-flex items-center gap-2 text-[13px] text-[var(--s-muted)] hover:text-[var(--s-ink)]">
          <ArrowLeft className="size-4" /> Back to {store.business.name}
        </Link>
        <div className="mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr]">
          <div className="grid gap-3 sm:grid-cols-[88px_1fr]">
            <div className="order-2 flex gap-3 overflow-x-auto sm:order-1 sm:flex-col">
              {product.images.slice(0, 5).map((src, i) => (
                <a key={src + i} href={`#img-${i}`} className={cn("block size-20 shrink-0 overflow-hidden border border-[var(--s-line)] bg-[var(--s-soft)]", t.card)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-full object-cover" loading="lazy" />
                </a>
              ))}
            </div>
            <div className="order-1 flex snap-x snap-mandatory gap-3 overflow-x-auto sm:order-2">
              {product.images.slice(0, 5).map((src, i) => (
                <div id={`img-${i}`} key={src + i} className={cn("aspect-square w-full shrink-0 snap-center overflow-hidden bg-[var(--s-soft)]", t.card)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={product.name} className="size-full object-cover" loading={i === 0 ? "eager" : "lazy"} />
                </div>
              ))}
            </div>
          </div>

          <div className="lg:pt-4">
            {product.category_name && <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{product.category_name}</p>}
            <h1 className={cn("mt-2 text-4xl leading-[1.02] sm:text-5xl", t.headingClass, upper && "uppercase")}>{product.name}</h1>
            {product.headline && <p className="mt-3 text-[17px] text-[var(--s-muted)]">{product.headline}</p>}
            <div className="mt-4 flex items-center gap-2 text-[14px]">
              {sample ? (
                <span className="text-[var(--s-muted)]">No reviews (sample listing)</span>
              ) : (
                <>
                  <span className="flex">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={cn("size-4", i < Math.round(avg) ? "fill-gold text-gold" : "text-[var(--s-line)]")} />
                    ))}
                  </span>
                  <span className="font-semibold">{avg.toFixed(1)}</span>
                  <a href="#reviews" className="text-[var(--s-muted)] underline-offset-4 hover:underline">{reviews.length} reviews</a>
                </>
              )}
            </div>
            <div className="mt-6 flex flex-wrap items-baseline gap-3 border-y border-[var(--s-line)] py-5">
              <span className={cn("text-4xl", t.headingClass)}>{formatINR(product.price)}</span>
              {off > 0 && (
                <>
                  <span className="text-lg text-[var(--s-muted)] line-through">{formatINR(product.reg_price)}</span>
                  <span className={cn("bg-[var(--s-accent)] px-2.5 py-1 text-[12px] font-bold text-[var(--s-on-accent)]", t.pill)}>Save {off}%</span>
                </>
              )}
              <span className="w-full text-[12px] text-[var(--s-muted)]">Inclusive of all taxes · {product.pack_name}{product.pack_info ? ` · ${product.pack_info}` : ""}</span>
            </div>
            <div className="mt-6">
              {sample ? <SampleBuyNote pill={t.pill} /> : <StoreBuyBox p={product} pill={t.pill} stock={toNumber(product.stock)} />}
            </div>
            <ul className="mt-6 grid gap-2 text-[14px] sm:grid-cols-2">
              {[
                [Truck, toNumber(product.price) >= 999 ? "Free delivery · ships in 24 h" : "Delivery in 2–7 days"],
                [RotateCcw, "Easy 7-day returns"],
                [ShieldCheck, "Secure payment · UPI, cards, COD"],
                [BadgeCheck, `Sold by ${store.business.name}`],
              ].map(([Icon, label], i) => {
                const I = Icon as typeof Truck;
                return (
                  <li key={i} className={cn("flex items-center gap-2.5 border border-[var(--s-line)] px-3 py-2.5", t.card)}>
                    <I className="size-4 text-[var(--s-accent)]" /> {label as string}
                  </li>
                );
              })}
            </ul>
            <div className="mt-8">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--s-muted)]">About this product</h2>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{product.description}</p>
            </div>
          </div>
        </div>

        {reviews.length > 0 && (
          <section id="reviews" className="mt-16 scroll-mt-24">
            <h2 className={cn("text-3xl", t.headingClass, upper && "uppercase")}>What buyers say</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {reviews.map((r) => (
                <figure key={r.id} className={cn("border border-[var(--s-line)] p-5", t.card)}>
                  <div className="flex gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={cn("size-3.5", i < Math.round(Number(r.rating)) ? "fill-gold text-gold" : "text-[var(--s-line)]")} />
                    ))}
                  </div>
                  {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                  <blockquote className="mt-1 text-[14px] leading-relaxed text-[var(--s-muted)]">{r.review}</blockquote>
                  <figcaption className="mt-3 text-[13px] font-semibold">
                    {r.name} {r.verified_purchase === 1 && <span className="font-normal text-[var(--s-muted)]">· verified buyer</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {others.length > 0 && (
          <section className="mt-16">
            <h2 className={cn("mb-6 text-3xl", t.headingClass, upper && "uppercase")}>More from {store.business.name}</h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {others.map((p) => (
                <StoreProductCard key={p.id} p={p} slug={slug} card={t.card} pill={t.pill} variant={t.slug === "atelier" ? "minimal" : t.dark ? "dark" : "default"} />
              ))}
            </div>
          </section>
        )}
      </div>
    </StoreFrame>
  );
}
