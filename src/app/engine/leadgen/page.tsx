import { getEngine } from "@/features/engine/shared/context";
import { loadMember } from "@/features/leadgen/member";
import { LeadgenPage } from "@/features/leadgen/components/LeadgenPage";

export const metadata = { title: "Lead generator" };

export default async function EngineLeadgen({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { me } = await getEngine();
  const m = (await loadMember("entrepreneur", me.id))!;
  return <LeadgenPage member={m} tab={(await searchParams).tab} />;
}
