import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { AdsPortal } from "@/features/ads/components/Portal";

export const metadata = { title: "Sky Ads · Seller Hub" };

export default async function SellerSkyAdsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [seller, sp] = await Promise.all([getSeller(), searchParams]);
  return (
    <>
      <PageHeader eyebrow="Ads" title="Sky Ads — your wallet, your places" subtitle="Pre-paid ads across Sky Brand: home, categories, search, blog and more. Your classic click campaigns stay on the Ads page." />
      <AdsPortal owner={{ role: seller.role, id: seller.id }} skin="seller" base="/seller/ads/sky" sp={sp} />
    </>
  );
}
