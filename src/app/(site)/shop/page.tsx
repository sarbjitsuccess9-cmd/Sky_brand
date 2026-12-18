import type { Metadata } from "next";
import { AdSlot } from "@/features/ads/components/AdSlot";
import { ShopHero } from "@/features/shop/components/ShopHero";
import { CategoryStrip, ShopListing } from "@/features/shop/components/Listing";
import { getCategory } from "@/features/catalog/queries";
import type { ShopParams } from "@/features/shop/params";
import { after } from "next/server";
import { logShopSearch } from "@/features/seo/searchLog";
import { buildMetadata, isFilteredListing } from "@/features/seo/metadata";
import { ShopHint } from "@/features/intent/components/ShopHint";

export async function generateMetadata({ searchParams }: { searchParams: Promise<ShopParams> }): Promise<Metadata> {
  const sp = await searchParams;
  // SEO: the clean /shop is canonical; filtered / searched / sorted views are duplicates, so noindex them.
  const filtered = isFilteredListing(sp as Record<string, string>);
  const b2b = sp.b2b === "1";
  const cleanB2b = b2b && Object.keys(sp).length === 1;
  return buildMetadata({
    title: sp.q ? `“${sp.q}” in the Sky Brand shop` : b2b ? "B2B and bulk orders from verified manufacturers" : "Shop online in India from verified sellers and founders",
    description: b2b ? "Wholesale packs, private label and MOQ-friendly pricing from verified manufacturers, traders and exporters. Send an enquiry or order in bulk on Sky Brand." : "Shop fashion, home, electronics, wellness and more from verified Indian sellers and founders on Sky Brand, with live prices, GST invoices and tracked delivery.",
    path: b2b && !sp.q ? "/shop?b2b=1" : "/shop", kicker: "Shop", noindex: filtered && !cleanB2b,
  });
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<ShopParams> }) {
  const sp = await searchParams;
  if (sp.q) after(() => logShopSearch(sp));
  const cat = sp.cat ? await getCategory(Number(sp.cat)) : null;
  const title = sp.q ? `Results for “${sp.q}”` : sp.b2b === "1" ? "Bulk orders," : cat ? cat.name : "Shop everything.";
  const accent = sp.q ? undefined : sp.b2b === "1" ? "factory prices." : cat ? undefined : "One sky.";
  const subtitle = sp.b2b === "1"
    ? "Wholesale packs, private label and MOQ-friendly pricing from verified manufacturers and exporters."
    : sp.q
      ? "Products, services and storefronts that match your search."
      : "Fashion, EVs, wellness, home, solar, services and more — from verified sellers and founders like you.";
  return (
    <>
      <ShopHero title={title} accent={accent} subtitle={subtitle} crumbs={sp.b2b === "1" ? [{ href: "/shop?b2b=1", label: "B2B & bulk" }] : []} />
      <ShopHint bulkView={sp.b2b === "1"} />
      <div className="wrap py-6 sm:py-8">
        <CategoryStrip activeId={cat?.id} />
        <AdSlot slot="search_top" query={sp.q} categoryId={cat?.id} className="mt-6" />
        <div className="mt-6 sm:mt-8">
          <ShopListing base="/shop" params={sp} />
        </div>
      </div>
    </>
  );
}
