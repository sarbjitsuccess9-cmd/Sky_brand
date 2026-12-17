import { notFound } from "next/navigation";
import { one } from "@/lib/db";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { canUseSkyScreening, moderationOn } from "@/features/opportunities/core";
import { saveJobAction } from "@/features/opportunities/engine-actions";
import { JobForm } from "@/features/opportunities/components/JobForm";
import { myJob } from "@/features/opportunities/queries";

export const metadata = { title: "Edit role" };

export default async function EditRole({ params }: { params: Promise<{ id: string }> }) {
  const { me } = await getEngine();
  const job = await myJob(me.id, Number((await params).id));
  if (!job) notFound();
  const [canSky, moderated, apps] = await Promise.all([canUseSkyScreening(me.subscription_plan), moderationOn(), one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_job_applications WHERE job_id = ?", [job.id])]);
  return (
    <>
      <PageHeader eyebrow="Hiring" title={`Edit: ${job.title}`} description={job.status === "open" && moderated ? "Changing the title or text sends the posting back to Sky for a quick re-check before it shows again." : undefined} />
      <div className="max-w-3xl"><JobForm job={job} action={saveJobAction} variant="engine" canSky={canSky || job.hire_mode === "sky"} modeLocked={Number(apps?.n ?? 0) > 0} publishLabel={job.status === "open" ? "Save and keep live" : moderated ? "Submit for review" : "Publish"} /></div>
    </>
  );
}
