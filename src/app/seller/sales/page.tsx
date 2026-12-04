import { getSeller } from "@/features/seller/identity";
import { PageHeader } from "@/features/seller/ui/kit";
import { SalesBoard } from "@/features/sales/components/SalesBoard";

export const metadata = { title: "Upcoming sales · Seller Hub" };

export default async function SellerSalesPage() {
  const seller = await getSeller();
  return (
    <>
      <PageHeader eyebrow="Grow" title="Upcoming sales" subtitle="Opt products in with your discount. Approved products get a sale badge and a place on the sales page." />
      <SalesBoard owner={{ role: seller.role, id: seller.id }} variant="seller" />
    </>
  );
}
