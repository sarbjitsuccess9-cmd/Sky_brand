import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { canUseSkyScreening, livePostCount, moderationOn, postLimit } from "@/features/opportunities/core";
import { saveJobAction } from "@/features/opportunities/engine-actions";
import { JobForm } from "@/features/opportunities/components/JobForm";
import Link from "next/link";

export const metadata = { title: "Post a role" };

export default async function NewRole() {
  const { me } = await getEngine();
  const [canSky, used, limit, moderated] = await Promise.all([canUseSkyScreening(me.subscription_plan), livePostCount(me.id), postLimit(me.subscription_plan), moderationOn()]);
  return (
    <>
      <PageHeader eyebrow="Hiring" title="Post a role" description={moderated ? "Sky reads every posting once before it goes public. That usually takes a few hours." : "Your posting goes live as soon as you publish."} />
      {used >= limit && <p className="mb-5 rounded-2xl bg-warn/10 px-4 py-3 text-[14px] text-warn">You have {used} of {limit} live postings. You can save a draft, but publishing needs a free slot. <Link href="/engine/billing" className="font-semibold underline">Upgrade your plan</Link></p>}
      <div className="max-w-3xl"><JobForm action={saveJobAction} variant="engine" canSky={canSky} publishLabel={moderated ? "Submit for review" : "Publish"} /></div>
    </>
  );
}
