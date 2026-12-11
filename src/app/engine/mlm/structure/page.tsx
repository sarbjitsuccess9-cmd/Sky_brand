import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { planAtLeast } from "@/features/home/planRank";
import { PlanFileStandalone } from "@/features/mlmbiz/components/PlanFileStandalone";
import { translate } from "@/features/mlmbiz/i18n/core";
import { COOKIE, isLang } from "@/features/mlmbiz/i18n/lang";
import { getProgram, planOf } from "@/features/mlmbiz/queries";
import { studioKeyOk } from "@/features/mlmbiz/studioKey";

export const metadata = { title: "Upload your own structure" };

export default async function StructurePage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  if (!studioKeyOk((await searchParams).key)) notFound(); // hidden tool: only reachable with the secret link
  const { me } = await getEngine();
  const c = (await cookies()).get(COOKIE)?.value;
  const lang = isLang(c) ? c : "en";
  const program = planAtLeast(me.subscription_plan, "summit") ? await getProgram(me.id) : null;
  const locked = !program || ["live", "paused", "closed"].includes(program.status);
  return (
    <>
      <PageHeader eyebrow="Grow · MLM business" title={translate(lang, "sk.title")} description={translate(lang, "sk.openSub")} />
      <Link href="/engine/mlm" className="mb-4 inline-block text-[14px] font-semibold text-brand underline">{translate(lang, "sk.back")}</Link>
      <PlanFileStandalone lang={lang} canUse={!locked} currentPlan={program ? planOf(program) : null} />
    </>
  );
}
