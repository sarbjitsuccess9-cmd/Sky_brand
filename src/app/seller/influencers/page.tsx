import { getSeller } from "@/features/seller/identity";
import { loadBrand } from "@/features/influencers/core";
import { BrandHub } from "@/features/influencers/components/BrandPages";

export const metadata = { title: "Creators · Seller Hub" };

export default async function SellerInfluencers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const seller = await getSeller();
  const brand = (await loadBrand(seller.role, seller.id))!;
  return <BrandHub brand={brand} sp={await searchParams} />;
}
