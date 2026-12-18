import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import { AdSlot } from "@/features/ads/components/AdSlot";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, ChevronRight, Star, Store } from "lucide-react";
import { boughtTogether, getProduct, getReviews, getSellerCard, listProducts, returnWindowFor } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { PdpGallery } from "@/features/catalog/components/PdpGallery";
import { PdpBuyBox } from "@/features/catalog/components/PdpBuyBox";
import { FrequentlyBought, RecentlyViewed } from "@/features/catalog/components/PdpClient";
import { BulkPricing, MlmNote, QuestionsList, RichDescription, SellerCard, TrustRow } from "@/features/catalog/components/PdpSections";
import { jsonLdString, productJsonLd } from "@/features/catalog/seo";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { moqOf } from "@/features/catalog/channels";
import { ratingSummary, relatedProducts } from "@/features/shop/queries";
import { ContentView } from "@/features/seo/components/ContentView";
import { MemberSwap } from "@/features/reviews/components/MemberSwap";
import { mlmNoteForMe, reviewsForMe } from "@/features/reviews/liveActions";
import { RatingSummary } from "@/features/reviews/components/RatingSummary";
import { ReviewList } from "@/features/reviews/components/ReviewList";
import { TrackView } from "@/features/visibility/components/TrackView";
import { razorpayEnabled } from "@/features/orders/razorpay";
import { saleBadgesFor } from "@/features/sales/queries";
import { SaleBadge } from "@/features/sales/components/SaleBadge";
import { getProductBilling } from "@/features/sales/billing";
import { billingLabel } from "@/features/sales/billing-label";
import { Carousel } from "@/components/ui/Interactive";
import { Avatar } from "@/components/ui/Bits";
import { Reveal } from "@/components/motion/Reveal";
import { env } from "@/lib/env";
import { one } from "@/lib/db";
import { samplesVisible } from "@/features/business/samples";
import { SampleBanner, SampleBuyNote } from "@/features/business/components/SampleNotice";
import { discountPercent, formatDate, idSlug, parseIdSlug, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

const plain = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct(parseIdSlug((await params).slug));
  if (!p) return { title: "Product not found", robots: { index: false } };
  if (p.is_sample === 1) return { title: `${p.name} (sample)`, robots: { index: false, follow: false } }; // sample listings are never indexed
  const lead = plain(p.headline) || plain(p.description);
  const description = (lead ? `${p.name}: ${lead}` : `${p.name} on Sky Brand — GST invoice, tracked delivery and easy returns.`).slice(0, 400);
  const url = `/shop/p/${idSlug(p.id, p.name)}`;
  return buildMetadata({ title: p.name, description, path: url, image: p.image_path || undefined, kicker: "Product" });
}

/** variant_options: JSON like [{"name":"Size","values":["S","M"]}] or {"Size":["S","M"]}; anything else is ignored. */
function parseVariants(raw: string | null, on: number): { name: string; values: string[] }[] {
  if (!on || !raw) return [];
  try {
    const j: unknown = JSON.parse(raw);
    const rows = Array.isArray(j) ? j : j && typeof j === "object" ? Object.entries(j).map(([name, values]) => ({ name, values })) : [];
    return rows
      .map((r) => {
        const o = r as { name?: unknown; values?: unknown; options?: unknown };
        const values = [o.values, o.options].find(Array.isArray) as unknown[] | undefined;
        return { name: String(o.name ?? ""), values: (values ?? []).map((v) => String(v)).filter(Boolean) };
      })
      .filter((v) => v.name && v.values.length);
  } catch {
    return [];
  }
}

export default async function ProductPage({ params }: Props) {
  const id = parseIdSlug((await params).slug);
  const p = await getProduct(id);
  if (!p) notFound();
  const sample = p.is_sample === 1; // labelled example listing: browse-only, no JSON-LD, no tracking, hidden when the admin switch is off
  if (sample && !(await samplesVisible())) notFound();
  // Cached, shared page: nothing here may depend on who is looking (no session, no cookies). The member-only bits — your own review box,
  // the MLM commission — are client islands that ask for them after the page has loaded (MemberSwap / MlmNoteForMembers).
  const role = p.seller_role ?? "sky";
  const sellerId = Number(p.seller_id ?? 0);
  const moq = moqOf(p.channel, p.moq);
  const [summary, reviews, related, fromSeller, together, seller, returnDays, sales, billing] = await Promise.all([
    ratingSummary(p.id),
    getReviews(p.id, 12),
    relatedProducts(p),
    role === "sky" ? Promise.resolve([]) : role === "entrepreneur" ? listProducts({ ebVendorId: sellerId, limit: 8, sample }) : listProducts({ sellerRole: role, sellerId, limit: 8 }),
    boughtTogether(p.id, p.category_id, 3),
    getSellerCard(role, sellerId, p.seller_name),
    returnWindowFor(role, sellerId),
    saleBadgesFor([p.id]),
    getProductBilling(p.id),
  ]);
  const price = toNumber(p.price);
  const regular = Math.max(price, toNumber(p.reg_price));
  const off = discountPercent(price, regular);
  const stock = Math.floor(toNumber(p.stock));
  const taxPercent = Math.max(0, toNumber(p.tax));
  const href = `/shop/p/${idSlug(p.id, p.name)}`;
  const avg = summary.count ? summary.avg : toNumber(p.rating);
  const hasWarranty = !!p.warranty && p.warranty !== "0";
  const sampleSlug = sample ? (await one<{ subdomain: string }>("SELECT subdomain FROM user_websites WHERE user_id = ? AND is_sample = 1 LIMIT 1", [sellerId]))?.subdomain ?? null : null;
  const storeHref = sample ? (sampleSlug ? `/store/${sampleSlug}` : null) : p.seller_slug ? `/store/${p.seller_slug}` : null;
  const cycle = billingLabel(billing, price);
  const sale = sales[p.id];

  const split = (s: string | null | undefined) => (s ?? "").split(/[·\n|]/).map((x) => x.trim()).filter(Boolean);
  const highlights = [...new Set([...split(p.headline), ...split(p.key_text)])].slice(0, 8);
  const specs: [string, string][] = (
    [
      ["Brand / seller", p.seller_name],
      ["Pack", [p.pack_name, p.pack_info].filter((x) => x && x !== "0").join(" · ")],
      ["Warranty", hasWarranty ? p.warranty : "As per manufacturer"],
      ["GST", `${taxPercent}% (included)`],
      ["Category", p.category_name ?? ""],
      ["Sold as", p.channel === "b2b" ? `Bulk · minimum ${moq} units` : p.channel === "mlm_special" ? "MLM special · single / kit" : "Retail"],
      ["SKU", p.sku && p.sku !== "0" ? p.sku : ""],
      ["Listed", formatDate(p.date_created)],
    ] as [string, string][]
  ).filter(([, v]) => v);
  const tags = [...new Set((p.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean))];
  const faq = [
    { q: "How long does delivery take?", a: `Enter your pincode above to see the date and delivery charge. ${p.delivery_free === 1 ? "This product ships free." : "Courier charges follow the seller's rates for your area."}` },
    { q: "Can I return it?", a: returnDays > 0 ? `Yes — within ${returnDays} days of delivery. Start a return from Account → Orders; we arrange pickup and refund once it reaches the seller.` : "This seller doesn't accept returns, so please check the details before ordering. Damaged or wrong items are always covered — contact us." },
    { q: "Do I get a GST invoice?", a: `Yes. Every order comes with a GST invoice${taxPercent ? ` (${taxPercent}% GST is included in the price)` : ""}. Add your GSTIN at checkout for input credit.` },
    { q: "What payment options are there?", a: razorpayEnabled() ? "Cash on Delivery, UPI, cards and net-banking, all secured by Razorpay." : "Cash on Delivery today — pay by cash or UPI when it arrives." },
    ...(hasWarranty ? [{ q: "Is there a warranty?", a: `${p.warranty}. Keep your invoice — it's your proof of purchase.` }] : []),
    ...(moq > 1 ? [{ q: "Can I order fewer than the minimum?", a: `This is a bulk product with a minimum order of ${moq} units. For smaller quantities, ask the seller.` }] : []),
    ...(cycle ? [{ q: "How does the subscription work?", a: `You're billed ${cycle}. You can cancel any time before the next cycle.` }] : []),
  ];
  const ld = productJsonLd({
    name: p.name,
    images: p.images,
    description: p.description || p.headline,
    sku: p.sku,
    brand: p.seller_name,
    price,
    inStock: stock >= moq,
    url: href,
    origin: env.appUrl,
    ratingAvg: avg,
    ratingCount: summary.count,
    reviews: reviews.slice(0, 5).map((r) => ({ author: r.name, rating: Number(r.rating), body: r.review, date: r.created_at })),
  });

  return (
    <div className="pb-28 sm:pb-0">
      {!sample && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(ld) }} />}
      {!sample && <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Shop", path: "/shop" }, ...(p.category_id && p.category_name ? [{ name: p.category_name, path: `/shop/category/${idSlug(p.category_id, p.category_name)}` }] : []), { name: p.name, path: href }])} />}
      {sample && <SampleBanner />}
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

      <section className="wrap mt-4 grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <div className="min-w-0 lg:sticky lg:top-40 lg:self-start">
          <PdpGallery
            images={p.images}
            name={p.name}
            badge={off > 0 ? <span className="rounded-lg bg-sale px-2.5 py-1 text-[12px] font-bold text-white">-{off}%</span> : undefined}
          />
        </div>

        <div className="min-w-0 space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              {role === "sky" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 font-semibold text-white"><BadgeCheck className="size-3.5" /> Sky Brand Official</span>
              ) : storeHref ? (
                <Link href={storeHref} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700 hover:bg-brand-100"><Store className="size-3.5" /> {p.seller_name}</Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700"><Store className="size-3.5" /> {p.seller_name}</span>
              )}
              {p.channel === "b2b" && <span className="rounded-full bg-ink/5 px-3 py-1 font-semibold">Bulk · MOQ {moq}</span>}
              {p.channel === "mlm_special" && <span className="rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1 font-semibold text-white">MLM special</span>}
              {p.is_trending === 1 && <span className="rounded-full bg-gold/15 px-3 py-1 font-semibold text-[#9a6400]">Trending</span>}
              <SaleBadge info={sale} />
            </div>
            <h1 className="mt-3 font-display text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-4xl">{p.name}</h1>
            {p.headline && <p className="mt-2 text-[15px] text-muted">{p.headline}</p>}
            {sample ? <p className="mt-3 text-[13px] text-muted">No reviews (sample listing)</p> : <a href="#reviews" className="mt-3 inline-flex min-h-11 items-center gap-2 text-[13px]">
              <span className="flex">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={cn("size-4", avg >= n - 0.25 ? "fill-gold text-gold" : "text-line")} />
                ))}
              </span>
              <b className="font-semibold">{avg.toFixed(1)}</b>
              <span className="text-muted underline-offset-2 hover:underline">{summary.count} review{summary.count === 1 ? "" : "s"}</span>
              <span className="text-faint">· {p.total_views.toLocaleString("en-IN")} views</span>
            </a>}
          </div>

          {sample ? <SampleBuyNote /> : <PdpBuyBox
            p={{
              id: p.id,
              name: p.name,
              price,
              regular,
              image: p.image_path,
              seller: p.seller_name,
              stock,
              moq,
              channel: p.channel ?? "retail",
              taxPercent,
              deliveryFree: p.delivery_free === 1,
              variants: parseVariants(p.variant_options, p.has_variants),
            }}
            razorpay={razorpayEnabled()}
            billing={cycle}
            saleNote={
              sale ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1.5 text-[12px] font-bold">
                  {sale.live ? `${sale.saleName} is live` : `${sale.saleName} starts ${formatDate(sale.startsAt, { day: "numeric", month: "short" })}`}
                </span>
              ) : null
            }
          />}

          {p.channel === "b2b" && <BulkPricing price={price} moq={moq} stock={stock} taxPercent={taxPercent} />}
          {p.channel === "mlm_special" && <MemberSwap roles={["network"]} load={mlmNoteForMe.bind(null, p.id)}><MlmNote commission={null} kind={null} /></MemberSwap>}
          <TrustRow returnDays={returnDays} warranty={hasWarranty ? p.warranty : null} />
          <SellerCard s={seller} id={sellerId} storeHref={storeHref} productId={p.id} productName={p.name} sample={sample} />
        </div>
      </section>

      <AdSlot slot="product_related" terms={p.name} className="wrap mt-10" />

      {/* Details */}
      <section className="wrap mt-12 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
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
          <div className="mt-5"><RichDescription text={p.description || p.headline || p.name} /></div>
          {tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {tags.map((t) => (
                <Link key={t} href={`/shop?q=${encodeURIComponent(t)}`} className="inline-flex min-h-9 items-center rounded-full border border-line px-3.5 text-[12px] text-muted hover:border-ink hover:text-ink">#{t}</Link>
              ))}
            </div>
          )}
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="font-display text-2xl font-bold tracking-tight">Key specifications</h2>
          <dl className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line text-[14px]">
            {specs.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[110px_1fr] gap-3 px-4 py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </section>

      {together.length > 0 && (
        <section className="wrap mt-12">
          <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">Frequently bought together</h2>
          <FrequentlyBought
            current={{ id: p.id, name: p.name, price: p.price, image_path: p.image_path, seller_name: p.seller_name }}
            others={together.map((x) => ({ id: x.id, name: x.name, price: x.price, image_path: x.image_path, seller_name: x.seller_name }))}
          />
        </section>
      )}

      <section className="wrap mt-12 grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:gap-10">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">Questions</h2>
          <p className="mt-1 text-[14px] text-muted">The answers buyers look for first. Anything else — ask the seller from the card above.</p>
        </div>
        <QuestionsList items={faq} />
      </section>

      {/* Ratings & reviews — src/features/reviews (verified buyers only; reads sky_reviews + legacy product_reviews) */}
      <section id="reviews" className="wrap mt-14 scroll-mt-48">
        <h2 className="font-display text-2xl font-bold tracking-tight">Ratings & reviews</h2>
        <div className="mt-5 grid gap-8 lg:grid-cols-[360px_1fr]">
          <RatingSummary target={{ type: "product", id: p.id }} />
          <MemberSwap load={reviewsForMe.bind(null, { type: "product", id: p.id }, href, "What buyers say")}>
            <ReviewList target={{ type: "product", id: p.id }} path={href} title="What buyers say" visitor />
          </MemberSwap>
        </div>
      </section>
      {!sample && <TrackView kind="product" id={p.id} />}
      {!sample && <ContentView kind="product" id={p.id} />}

      {fromSeller.filter((x) => x.id !== p.id).length > 0 && (
        <section className="wrap mt-14">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-bold tracking-tight">More from {p.seller_name}</h2>
            {storeHref && <Link href={storeHref} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand">Visit store →</Link>}
          </div>
          <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 sm:gap-4">
            {fromSeller.filter((x) => x.id !== p.id).map((x) => (
              <ProductCard key={x.id} p={x} />
            ))}
          </Carousel>
        </section>
      )}

      <section className="wrap mt-14">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">Similar products</h2>
          <Link href={p.category_id && p.category_name ? `/shop/category/${idSlug(p.category_id, p.category_name)}` : "/shop"} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand">See all →</Link>
        </div>
        <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 sm:gap-4">
          {related.map((x) => (
            <ProductCard key={x.id} p={x} />
          ))}
        </Carousel>
      </section>

      <RecentlyViewed currentId={p.id} />
      <div className="h-14" />
    </div>
  );
}

// Public page: built once and shared (ISR), refreshed every 60 s so price / stock / badges stay current, and at once when staff or the
// seller edit the product (revalidateProduct in src/lib/publicCache.ts). No cookies in here — see the comment in ProductPage.
export const revalidate = 60;
export function generateStaticParams() {
  return []; // nothing at build time; each product is generated on its first visit, then cached
}
