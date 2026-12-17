import type { Metadata } from "next";
import { listProducts } from "@/features/catalog/queries";
import { getStoreBySlug, getStoreGallery, getStoreReviews, getStoreStats } from "@/features/storefront/queries";
import { loadStore } from "@/features/storefront/load";
import { StoreFrame } from "@/features/storefront/components/StoreFrame";
import { StoreSections } from "@/features/storefront/components/StoreSections";
import { storeMetadata, StoreJsonLd } from "@/features/seo/storefront";
import { SampleBanner } from "@/features/business/components/SampleNotice";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const store = await getStoreBySlug((await params).slug);
  if (!store) return { title: "Store not found", robots: { index: false } };
  return storeMetadata(store); // SEO module: title / description / social card / robots (owner overrides in sky_seo_store)
}

// /store/<slug> — an entrepreneur's live storefront, rendered from user_websites.settings + its template.
export default async function StorePage({ params }: Params) {
  const { slug } = await params;
  const { store, isOwner, templates } = await loadStore(slug);
  const sample = store.isSample; // labelled example store: browse-only products, no reviews/orders/JSON-LD
  const [products, reviews, gallery, stats] = await Promise.all([
    listProducts({ ebVendorId: store.ownerId, limit: 40, sort: "popular", sample }),
    sample ? Promise.resolve([]) : getStoreReviews(store.ownerId, 6),
    sample ? Promise.resolve([] as string[]) : getStoreGallery(store.ownerId, 8),
    sample ? Promise.resolve({ products: 0, orders: 0, rating: 0 }) : getStoreStats(store.ownerId),
  ]);
  const gal = sample ? products.slice(0, 8).map((p) => p.image_path) : gallery;
  return (
    <StoreFrame store={store} isOwner={isOwner} templates={templates}>
      {sample && <SampleBanner themed />}
      {!sample && <StoreJsonLd store={store} products={products} rating={stats.rating ? { value: stats.rating, count: reviews.length } : null} />}
      <StoreSections d={{ store, products, reviews, gallery: gal, stats: sample ? { products: products.length, orders: 0, rating: 0 } : stats, isOwner }} />
    </StoreFrame>
  );
}
