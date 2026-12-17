import Link from "next/link";
import { Briefcase, ExternalLink, Plus, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { livePostCount, postLimit } from "@/features/opportunities/core";
import { myJobs } from "@/features/opportunities/queries";
import { JOB_STATUS_TONE, KIND_LABEL, STAGE_LABEL, whereLine, type JobKind, type JobStatus, type Stage } from "@/features/opportunities/types";

export const metadata = { title: "Hiring" };

const STATUS_NOTE: Record<string, string> = { draft: "Draft", pending: "Waiting for Sky review", open: "Live", paused: "Paused", closed: "Closed", rejected: "Needs changes" };

export default async function HiringHome() {
  const { me } = await getEngine();
  const [jobs, used, limit] = await Promise.all([myJobs(me.id), livePostCount(me.id), postLimit(me.subscription_plan)]);
  const canPost = used < limit;
  return (
    <>
      <PageHeader eyebrow="Grow · Team" title="Hiring" description="Post a role, let candidates apply from the Opportunities page, and run the whole pipeline here: screening, interviews, offers." actions={
        <Link href="/engine/hiring/new" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-glow hover:bg-brand-600"><Plus className="size-4" /> Post a role</Link>
      } />
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-line bg-white px-5 py-3.5 text-[13.5px]">
        <span><b>{used}</b> of <b>{limit}</b> live postings used on your plan.</span>
        {!canPost && <Link href="/engine/billing" className="font-semibold text-brand">Upgrade for more →</Link>}
        <Link href="/opportunities" className="ml-auto inline-flex items-center gap-1 font-semibold text-brand">See the public Opportunities page <ExternalLink className="size-3.5" /></Link>
      </div>
      {jobs.length === 0 ? (
        <div className="grid place-items-center rounded-3xl border border-dashed border-line bg-white p-12 text-center">
          <Briefcase className="size-9 text-brand" />
          <p className="mt-3 font-display text-xl font-bold">No roles yet</p>
          <p className="mt-1 max-w-md text-[14px] text-muted">Hiring your first person? Pick “Hire through Sky” and our HR team screens applicants before you spend time on them.</p>
          <Link href="/engine/hiring/new" className="mt-5 inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Post your first role</Link>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link href={`/engine/hiring/${j.id}`} className="block h-full rounded-3xl border border-line bg-white p-5 transition hover:border-brand/30 hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-[18px] font-bold leading-snug tracking-[-0.02em]">{j.title}</h2>
                    <p className="mt-0.5 text-[13px] text-muted">{KIND_LABEL[j.kind as JobKind]} · {whereLine(j)} · {j.openings} opening{j.openings === 1 ? "" : "s"}</p>
                  </div>
                  <Badge tone={JOB_STATUS_TONE[j.status as JobStatus]}>{STATUS_NOTE[j.status]}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {j.hire_mode === "sky" ? <Badge tone="ok"><ShieldCheck className="size-3" /> Screened by Sky HR</Badge> : <Badge tone="muted">Direct</Badge>}
                  {j.new_count > 0 && <Badge tone="sale">{j.new_count} new</Badge>}
                </div>
                <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted"><Users className="size-4" /> <b className="text-ink">{j.total}</b> in your pipeline
                  {(["shortlisted", "company_hr", "interview", "offer", "hired"] as Stage[]).filter((s) => j.by_stage[s]).map((s) => <span key={s}>{STAGE_LABEL[s]}: <b className="text-ink">{j.by_stage[s]}</b></span>)}</p>
                {j.review_note && j.status === "rejected" && <p className="mt-3 rounded-xl bg-sale/10 p-3 text-[13px] text-sale">Sky says: {j.review_note}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
