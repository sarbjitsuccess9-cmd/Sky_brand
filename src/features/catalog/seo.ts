// Structured data for product pages. Pure (no server-only imports) so the SEO fork and the storefronts can reuse it:
//   <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(productJsonLd(input)) }} />

export type ProductJsonLdInput = {
  name: string;
  /** Image URLs — relative paths are made absolute with `origin`. */
  images: string[];
  description?: string | null;
  sku?: string | null;
  brand?: string | null;
  /** Selling price in INR. */
  price: number;
  inStock: boolean;
  /** Canonical product URL (absolute, or relative to `origin`). */
  url: string;
  /** Average rating (0–5) and count; omitted from the output when there are no reviews. */
  ratingAvg?: number | null;
  ratingCount?: number | null;
  /** ISO date (YYYY-MM-DD) the price is valid until; defaults to 30 days from now. */
  priceValidUntil?: string;
  reviews?: { author: string; rating: number; body: string; date?: string }[];
  /** e.g. "https://skybrand.in" — defaults to APP_URL. */
  origin?: string;
};

const abs = (u: string, origin: string) => (/^(https?:)?\/\//i.test(u) ? u : `${origin}${u.startsWith("/") ? "" : "/"}${u}`);

export function productJsonLd(p: ProductJsonLdInput): Record<string, unknown> {
  const origin = (p.origin ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const until = p.priceValidUntil ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const out: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    image: p.images.filter(Boolean).map((u) => abs(u, origin)),
    url: abs(p.url, origin),
    offers: {
      "@type": "Offer",
      url: abs(p.url, origin),
      priceCurrency: "INR",
      price: Number(p.price).toFixed(2),
      priceValidUntil: until,
      availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };
  if (p.description) out.description = p.description.replace(/\s+/g, " ").trim().slice(0, 5000);
  if (p.sku && p.sku !== "0") out.sku = p.sku;
  if (p.brand) out.brand = { "@type": "Brand", name: p.brand };
  if (p.ratingCount && p.ratingCount > 0 && p.ratingAvg) {
    out.aggregateRating = { "@type": "AggregateRating", ratingValue: Number(p.ratingAvg).toFixed(1), reviewCount: p.ratingCount, bestRating: 5, worstRating: 1 };
  }
  if (p.reviews?.length) {
    out.review = p.reviews.slice(0, 5).map((r) => ({
      "@type": "Review",
      author: { "@type": "Person", name: r.author },
      reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      reviewBody: r.body,
      ...(r.date ? { datePublished: r.date.slice(0, 10) } : {}),
    }));
  }
  return out;
}

/** JSON for a <script type="application/ld+json"> body — `<` is escaped so product text can't close the tag. */
export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
