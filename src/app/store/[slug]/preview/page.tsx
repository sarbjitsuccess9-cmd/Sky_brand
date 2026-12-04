import { notFound } from "next/navigation";
import { listProducts } from "@/features/catalog/queries";
import { getStoreGallery, getStoreReviews, getStoreStats, listTemplates } from "@/features/storefront/queries";
import { loadStore } from "@/features/storefront/load";
import { StorePreview } from "@/features/storefront/components/StorePreview";

export const metadata = { title: "Storefront preview", robots: { index: false } };

// /store/<slug>/preview — owner-only live preview used by Engine → Storefront (iframe + postMessage).
export default async function StorePreviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { store, isOwner } = await loadStore(slug);
  if (!isOwner) notFound();
  const [products, reviews, gallery, stats, templates] = await Promise.all([
    listProducts({ ebVendorId: store.ownerId, limit: 24, sort: "popular" }),
    getStoreReviews(store.ownerId, 6),
    getStoreGallery(store.ownerId, 8),
    getStoreStats(store.ownerId),
    listTemplates(),
  ]);
  const configs = Object.fromEntries(templates.map((t) => [t.slug, t.config]));
  return <StorePreview store={store} data={{ products, reviews, gallery, stats }} configs={configs} />;
}
