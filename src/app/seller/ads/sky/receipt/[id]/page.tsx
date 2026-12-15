import { notFound } from "next/navigation";
import { getSeller } from "@/features/seller/identity";
import { getTopupFor } from "@/features/ads/queries";
import { Receipt } from "@/features/ads/components/Receipt";

export const metadata = { title: "Ad wallet receipt", robots: { index: false } };

export default async function SellerReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const [seller, { id }] = await Promise.all([getSeller(), params]);
  const r = await getTopupFor(Number(id), { role: seller.role, id: seller.id });
  if (!r) notFound();
  return <Receipt topup={r.topup} advertiser={r.advertiser} back="/seller/ads/sky?tab=wallet" />;
}
