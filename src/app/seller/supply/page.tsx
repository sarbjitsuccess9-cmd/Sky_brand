import { redirect } from "next/navigation";
import { currentMe } from "@/features/supply/me";
import { loadSupply, type SupplySearch } from "@/features/supply/load";
import { SupplyApp } from "@/features/supply/components/SupplyApp";
import { PageHeader } from "@/features/seller/ui/kit";

export const metadata = { title: "Supply network · Seller Hub" };

export default async function SellerSupplyPage({ searchParams }: { searchParams: Promise<SupplySearch> }) {
  const me = await currentMe();
  if (me.role === "entrepreneur") redirect("/engine/supply");
  const data = await loadSupply(me, await searchParams);
  return (
    <>
      <PageHeader title="Supply network" subtitle="Connect with suppliers and buyers on Sky, plan your supply chain, order automation and book warehouse space." />
      <SupplyApp data={data} />
    </>
  );
}
