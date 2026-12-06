import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { PromoBoard } from "@/features/visibility/components/PromoBoard";

export const metadata = { title: "Promote your business" };

export default async function EnginePromotePage() {
  const { me } = await getEngine();
  return (
    <>
      <PageHeader eyebrow="Grow · Advertising" title="Be seen first" description="Highlight your business or a product on the home page, category pages and search. Higher plans include free highlight days every month." />
      <PromoBoard owner={{ role: "entrepreneur", id: me.id }} variant="engine" />
    </>
  );
}
