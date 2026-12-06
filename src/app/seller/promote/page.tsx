import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { PromoBoard } from "@/features/visibility/components/PromoBoard";

export const metadata = { title: "Promote · Seller Hub" };

export default async function SellerPromotePage() {
  const seller = await getSeller();
  return (
    <>
      <PageHeader eyebrow="Grow" title="Promote your listings" subtitle="Buy a highlighted place on the home page, category pages and search. You pay per day; stats show what you got." />
      <PromoBoard owner={{ role: seller.role, id: seller.id }} variant="seller" />
    </>
  );
}
