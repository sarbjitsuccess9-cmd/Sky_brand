import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Bits";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { getJob } from "@/features/opportunities/core";
import { adminSaveJobAction, jobDecisionAction } from "@/features/opportunities/admin-actions";
import { JobDecisionForm } from "@/features/opportunities/components/AdminHiringBits";
import { JobForm } from "@/features/opportunities/components/JobForm";
import { JOB_STATUS_TONE, KIND_LABEL, payLine, whereLine, type JobKind, type JobStatus } from "@/features/opportunities/types";

export const metadata = { title: "Posting" };

export default async function AdminJob({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requirePermission("hiring", "view");
  const job = await getJob(Number((await params).id));
  if (!job) notFound();
  const sp = await searchParams;
  const canEdit = await can("hiring", "edit");
  return (
    <div>
      <PageHeader title={job.title} description={`${job.company_name} · ${KIND_LABEL[job.kind as JobKind]} · ${whereLine(job)}`} actions={<><Badge tone={JOB_STATUS_TONE[job.status as JobStatus]}>{job.status}</Badge>{job.status === "open" && <Link href={`/opportunities/${job.slug}`} target="_blank" className="text-[13px] font-semibold text-brand">Public page</Link>}</>} />
      {sp.saved && <p className="mb-4 rounded-xl bg-ok/10 px-4 py-2.5 text-[13.5px] text-ok">Saved.</p>}
      {canEdit && <div className="mb-5"><JobDecisionForm id={job.id} status={job.status} featured={!!job.is_featured} owner={job.owner_kind} action={jobDecisionAction} /></div>}
      {job.owner_kind === "sky" && canEdit ? (
        <div className="max-w-3xl"><JobForm job={job} action={adminSaveJobAction} variant="admin" canSky publishLabel={job.status === "open" ? "Save and keep live" : "Publish"} /></div>
      ) : (
        <div className="max-w-3xl space-y-4">
          <Panel title="Posting by the company (read only)">
            <p className="text-[13px] text-muted">{job.hire_mode === "sky" ? "Hire through Sky" : "Direct"} · {payLine(job) ?? "pay not shown"} · {job.openings} opening(s) · skills: {job.skills || "none"}</p>
            <p className="mt-3 whitespace-pre-line text-[14px]">{job.description}</p>
            {job.requirements && <p className="mt-3 whitespace-pre-line text-[14px]"><b>Requirements:</b> {job.requirements}</p>}
          </Panel>
          <Link href={`/admin/hiring?tab=all&job=${job.id}`} className="text-[13px] font-semibold text-brand">See its candidates in the desk</Link>
        </div>
      )}
    </div>
  );
}
