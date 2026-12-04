import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, ChevronRight, FileText, MapPin, RotateCcw, ShieldCheck, Star, Store, Tag, Truck } from "lucide-react";
import { getProduct, getReviews } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { hasReviewed, moreFromSeller, ratingSummary, recordView, relatedProducts } from "@/features/shop/queries";
import { ProductGallery } from "@/features/shop/components/ProductGallery";
import { BuyBox } from "@/features/shop/components/BuyBox";
import { ReviewForm } from "@/features/shop/components/ReviewForm";
import { Carousel } from "@/components/ui/Interactive";
import { Avatar, Price } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Motion";
import { getSession } from "@/lib/session";
import { discountPercent, formatDate, idSlug, parseIdSlug, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct(parseIdSlug((await params).slug));
  if (!p) return { title: "Product not found" };
  return { title: p.name, description: p.headline ?? undefined, openGraph: { images: [p.image_path] } };
}

export default async function ProductPage({ params }: Props) {
  const id = parseIdSlug((await params).slug);
  const p = await getProduct(id);
  if (!p) notFound();
  const session = await getSession();
  const isCustomer = session?.role === "customer";
  const [summary, reviews, related, fromSeller, reviewed] = await Promise.all([
    ratingSummary(p.id),
    getReviews(p.id, 12),
    relatedProducts(p),
    p.eb_vendor_id ? moreFromSeller(p.eb_vendor_id, p.id) : Promise.resolve([]),
    isCustomer ? hasReviewed(session.uid, p.id) : Promise.resolve(false),
    recordView(p.id),
  ]);
  const price = toNumber(p.price);
  const regular = Math.max(price, toNumber(p.reg_price));
  const off = discountPercent(price, regular);
  const stock = Math.floor(toNumber(p.stock));
  const highlights = (p.headline ?? "").split("·").map((s) => s.trim()).filter(Boolean);
  const href = `/shop/p/${idSlug(p.id, p.name)}`;
  const avg = summary.count ? summary.avg : toNumber(p.rating);

  return (
    <div className="pb-24 sm:pb-0">
      <div className="wrap pt-4">
        <nav aria-label="Breadcrumb" className="no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap text-[12px] text-muted">
          <Link href="/" className="hover:text-ink">Home</Link>
          <ChevronRight className="size-3" />
          <Link href="/shop" className="hover:text-ink">Shop</Link>
          {p.category_id && p.category_name && (
            <>
              <ChevronRight className="size-3" />
              <Link href={`/shop/category/${idSlug(p.category_id, p.category_name)}`} className="hover:text-ink">{p.category_name}</Link>
            </>
          )}
          <ChevronRight className="size-3" />
          <span className="truncate text-ink">{p.name}</span>
        </nav>
      </div>

      <section className="wrap mt-4 grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <ProductGallery
          images={p.images}
          name={p.name}
          badge={off > 0 ? <span className="rounded-lg bg-sale px-2.5 py-1 text-[12px] font-bold text-white">-{off}% today</span> : undefined}
        />

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {p.seller_slug ? (
              <Link href={`/store/${p.seller_slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700 hover:bg-brand-100">
                <Store className="size-3.5" /> {p.seller_name}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 font-semibold text-white">
                <BadgeCheck className="size-3.5" /> Sky Brand Official
              </span>
            )}
            {p.is_trending === 1 && <span className="rounded-full bg-gold/15 px-3 py-1 font-semibold text-[#9a6400]">Trending</span>}
            {p.category_name && <span className="text-muted">{p.category_name}</span>}
          </div>

          <h1 className="mt-3 font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[40px]">{p.name}</h1>
          {p.headline && <p className="mt-2 text-[15px] text-muted">{p.headline}</p>}

          <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-[13px]">
            <span className="flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className={cn("size-4", avg >= n - 0.25 ? "fill-gold text-gold" : "text-line")} />
              ))}
            </span>
            <b className="font-semibold">{avg.toFixed(1)}</b>
            <span className="text-muted underline-offset-2 hover:underline">{summary.count} reviews</span>
            <span className="text-faint">· {p.total_views.toLocaleString("en-IN")} views</span>
          </a>

          <div className="mt-5 rounded-3xl bg-mist p-5">
            <Price price={price} regular={regular} size="lg" />
            <p className="mt-1 text-[12px] text-muted">Inclusive of all taxes · GST invoice available</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium shadow-card">
                <Tag className="size-3.5 text-brand" /> Extra 10% off with <b className="font-mono">SKYFIRST</b>
              </span>
              {p.delivery_free === 1 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium shadow-card">
                  <Truck className="size-3.5 text-ok" /> Free delivery
                </span>
              )}
              {price >= 3000 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium shadow-card">
                  No-cost EMI from ₹{Math.ceil(price / 6).toLocaleString("en-IN")}/mo
                </span>
              )}
            </div>
          </div>

          <div className="mt-5">
            <BuyBox p={{ id: p.id, name: p.name, price, regular, image: p.image_path, seller: p.seller_name, stock, moq: p.moq == null ? undefined : Number(p.moq), channel: p.channel }} />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [RotateCcw, "7-day returns"],
              [ShieldCheck, "100% genuine"],
              [FileText, "GST invoice"],
              [Truck, "Tracked delivery"],
            ].map(([Icon, label]) => {
              const I = Icon as typeof Truck;
              return (
                <div key={label as string} className="flex flex-col items-center gap-1.5 rounded-2xl border border-line p-3 text-center text-[12px] font-medium">
                  <I className="size-5 text-brand" /> {label as string}
                </div>
              );
            })}
          </div>

          {p.eb_vendor_id && p.seller_slug && (
            <Link href={`/store/${p.seller_slug}`} className="group mt-5 flex items-center gap-4 rounded-2xl border border-line p-4 transition hover:border-ink hover:shadow-card">
              <Avatar name={p.seller_name} src={p.seller_logo} size={48} className="rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wider text-faint">Sold by an independent founder</p>
                <p className="font-display text-lg font-bold">{p.seller_name}</p>
                {p.seller_city && <p className="flex items-center gap-1 text-[12px] text-muted"><MapPin className="size-3" /> {p.seller_city}</p>}
              </div>
              <span className="text-[13px] font-semibold text-brand transition group-hover:translate-x-1">Visit store →</span>
            </Link>
          )}
        </div>
      </section>

      {/* Details */}
      <section className="wrap mt-14 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <Reveal>
          <h2 className="font-display text-2xl font-bold tracking-tight">About this product</h2>
          {highlights.length > 0 && (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {highlights.map((h, hi) => (
                <li key={`${hi}-${h}`} className="flex items-start gap-2 rounded-xl bg-mist px-4 py-3 text-[14px]">
                  <BadgeCheck className="mt-0.5 size-4 shrink-0 text-brand" /> {h}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-5 max-w-[68ch] text-[15px] leading-relaxed text-ink/80">{p.description}</p>
          {p.tags && (
            <div className="mt-5 flex flex-wrap gap-2">
              {[...new Set(p.tags.split(",").map((t) => t.trim()).filter(Boolean))].map((t) => (
                <Link key={t} href={`/shop?q=${encodeURIComponent(t)}`} className="rounded-full border border-line px-3 py-1 text-[12px] text-muted hover:border-ink hover:text-ink">
                  #{t}
                </Link>
              ))}
            </div>
          )}
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="font-display text-2xl font-bold tracking-tight">Specifications</h2>
          <dl className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line text-[14px]">
            {[
              ["SKU", p.sku],
              ["Pack", [p.pack_name, p.pack_info].filter(Boolean).join(" · ")],
              ["Warranty", p.warranty && p.warranty !== "0" ? p.warranty : "As per manufacturer"],
              ["GST", `${p.tax}%`],
              ["Category", p.category_name ?? "—"],
              ["Seller", p.seller_name],
              ["Listed", formatDate(p.date_created)],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-4 py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </section>

      {/* Reviews */}
      <section id="reviews" className="wrap mt-14 scroll-mt-48">
        <h2 className="font-display text-2xl font-bold tracking-tight">Ratings & reviews</h2>
        <div className="mt-5 grid gap-8 lg:grid-cols-[320px_1fr]">
          <div className="space-y-5">
            <div className="rounded-3xl bg-night p-6 text-white">
              <p className="font-display text-6xl font-extrabold">{avg.toFixed(1)}</p>
              <div className="mt-1 flex">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={cn("size-5", avg >= n - 0.25 ? "fill-gold text-gold" : "text-white/20")} />
                ))}
              </div>
              <p className="mt-1 text-[13px] text-white/60">Based on {summary.count} reviews</p>
              <div className="mt-5 space-y-2">
                {([5, 4, 3, 2, 1] as const).map((s) => {
                  const n = summary.buckets[s];
                  const pct = summary.count ? (n / summary.count) * 100 : 0;
                  return (
                    <div key={s} className="flex items-center gap-2 text-[12px]">
                      <span className="w-6 text-white/70">{s}★</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full rounded-full bg-gradient-to-r from-brand to-glow" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="w-6 text-right text-white/60">{n}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <ReviewForm productId={p.id} canReview={isCustomer} alreadyReviewed={reviewed} loginHref={`/login?next=${encodeURIComponent(`${href}#reviews`)}`} />
          </div>
          <div className="grid content-start gap-3 sm:grid-cols-2">
            {reviews.length ? (
              reviews.map((r) => (
                <article key={r.id} className="rounded-2xl border border-line p-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{r.name}</p>
                      <p className="text-[11px] text-faint">{formatDate(r.created_at)}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[12px] font-bold text-ok">
                      {Number(r.rating).toFixed(1)} <Star className="size-3 fill-ok" />
                    </span>
                  </div>
                  {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
                  <p className="mt-1 text-[14px] leading-relaxed text-ink/80">{r.review}</p>
                  {r.verified_purchase === 1 && (
                    <p className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-ok"><BadgeCheck className="size-3.5" /> Verified purchase</p>
                  )}
                </article>
              ))
            ) : (
              <p className="rounded-2xl bg-mist p-6 text-sm text-muted sm:col-span-2">No reviews yet — be the first to share how it went.</p>
            )}
          </div>
        </div>
      </section>

      {fromSeller.length > 0 && (
        <section className="wrap mt-14">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight">More from {p.seller_name}</h2>
            {p.seller_slug && <Link href={`/store/${p.seller_slug}`} className="text-sm font-semibold text-brand">Visit store →</Link>}
          </div>
          <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 sm:gap-4">
            {fromSeller.map((x) => (
              <ProductCard key={x.id} p={x} />
            ))}
          </Carousel>
        </section>
      )}

      <section className="wrap mt-14 pb-14">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="font-display text-2xl font-bold tracking-tight">You might also love</h2>
          <Link href="/shop" className="text-sm font-semibold text-brand">Shop all →</Link>
        </div>
        <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 sm:gap-4">
          {related.map((x) => (
            <ProductCard key={x.id} p={x} />
          ))}
        </Carousel>
      </section>
    </div>
  );
}
