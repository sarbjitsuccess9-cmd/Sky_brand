import { getEngine } from "@/features/engine/shared/context";
import { loadBrand } from "@/features/influencers/core";
import { BrandHub } from "@/features/influencers/components/BrandPages";

export const metadata = { title: "Creators" };

export default async function EngineInfluencers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { me } = await getEngine();
  const brand = (await loadBrand("entrepreneur", me.id))!;
  return <BrandHub brand={brand} sp={await searchParams} />;
}
