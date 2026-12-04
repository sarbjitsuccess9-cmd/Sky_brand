import { getSeller } from "@/features/seller/identity";
import { loadMember } from "@/features/leadgen/member";
import { LeadgenPage } from "@/features/leadgen/components/LeadgenPage";

export const metadata = { title: "Lead generator · Seller Hub" };

export default async function SellerLeadgen({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const seller = await getSeller();
  const m = (await loadMember(seller.role, seller.id))!;
  return <LeadgenPage member={m} tab={(await searchParams).tab} />;
}
