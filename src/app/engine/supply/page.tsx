import { redirect } from "next/navigation";
import { currentMe } from "@/features/supply/me";
import { loadSupply, type SupplySearch } from "@/features/supply/load";
import { SupplyApp } from "@/features/supply/components/SupplyApp";
import { PageHeader } from "@/features/engine/shared/ui";

export const metadata = { title: "Supply network" };

export default async function EngineSupplyPage({ searchParams }: { searchParams: Promise<SupplySearch> }) {
  const me = await currentMe();
  if (me.role !== "entrepreneur") redirect("/seller/supply");
  const data = await loadSupply(me, await searchParams);
  return (
    <>
      <PageHeader
        eyebrow="Grow · Supply network"
        title="Find suppliers. Build your supply chain."
        description="Connect with businesses already on Sky, chat, rate them, draw your pipeline from supplier to customer, and automate the boring parts."
      />
      <SupplyApp data={data} />
    </>
  );
}
