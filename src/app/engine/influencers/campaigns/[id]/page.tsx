import { getEngine } from "@/features/engine/shared/context";
import { loadBrand } from "@/features/influencers/core";
import { CampaignDetail } from "@/features/influencers/components/BrandPages";

export const metadata = { title: "Creator campaign" };

export default async function EngineCampaign({ params }: { params: Promise<{ id: string }> }) {
  const { me } = await getEngine();
  const brand = (await loadBrand("entrepreneur", me.id))!;
  return <CampaignDetail brand={brand} id={Number((await params).id)} />;
}
