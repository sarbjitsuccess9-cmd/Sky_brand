import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { AdsPortal } from "@/features/ads/components/Portal";

export const metadata = { title: "Advertise on Sky Brand" };

export default async function EngineAdsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ me }, sp] = await Promise.all([getEngine(), searchParams]);
  return (
    <>
      <PageHeader eyebrow="Grow · Advertising" title="Show your business to more buyers" description="Pay only for views or clicks, from a wallet you control. Highlights on the Promote page are free-form boosts; ads here are paid placements marked “Sponsored”." />
      <AdsPortal owner={{ role: "entrepreneur", id: me.id }} skin="engine" base="/engine/ads" sp={sp} />
    </>
  );
}
