import { getSeller } from "@/features/seller/identity";
import { loadBrand } from "@/features/influencers/core";
import { CampaignDetail } from "@/features/influencers/components/BrandPages";

export const metadata = { title: "Creator campaign · Seller Hub" };

export default async function SellerCampaign({ params }: { params: Promise<{ id: string }> }) {
  const seller = await getSeller();
  const brand = (await loadBrand(seller.role, seller.id))!;
  return <CampaignDetail brand={brand} id={Number((await params).id)} />;
}
