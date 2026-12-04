import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { SalesBoard } from "@/features/sales/components/SalesBoard";

export const metadata = { title: "Upcoming sales" };

export default async function EngineSalesPage() {
  const { me } = await getEngine();
  return (
    <>
      <PageHeader eyebrow="Grow · Promotions" title="Join the next big sale" description="Opt in the products you want to feature. Approved products get a sale badge, a spot on the sales page and our promotion to thousands of shoppers." />
      <SalesBoard owner={{ role: "entrepreneur", id: me.id }} variant="engine" />
    </>
  );
}
