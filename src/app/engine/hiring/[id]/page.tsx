import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Pencil, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { one } from "@/lib/db";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { setJobStatusAction } from "@/features/opportunities/engine-actions";
import { JobStatusButtons } from "@/features/opportunities/components/JobStatusButtons";
import { myJob, pipelineFor, type PipelineCard } from "@/features/opportunities/queries";
import { JOB_STATUS_TONE, KIND_LABEL, STAGE_LABEL, whereLine, type JobKind, type JobStatus, type Stage } from "@/features/opportunities/types";
import { formatDate, timeAgo } from "@/lib/format";

export const metadata = { title: "Pipeline" };

const COLUMNS: Stage[] = ["shortlisted", "company_hr", "interview", "offer", "hired"];

function Card({ c, jobId }: { c: PipelineCard; jobId: number }) {
  return (
    <Link href={`/engine/hiring/${jobId}/a/${c.id}`} className="block rounded-2xl border border-line bg-white p-3.5 transition hover:border-brand/40 hover:shadow-card">
      <p className="font-semibold leading-tight">{c.name}</p>
      {c.headline && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{c.headline}</p>}
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-faint">
        {c.city && <span>{c.city}</span>}{c.experience_years != null && <span>{c.experience_years} yrs</span>}<span>{timeAgo(c.stage_changed_at)}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {c.sky_score != null && <Badge tone="gold">Sky {c.sky_score}/10</Badge>}
        {c.company_score != null && <Badge tone="gold">You {c.company_score}/10</Badge>}
        {c.next_interview && <Badge tone="brand">Interview {formatDate(c.next_interview, { day: "numeric", month: "short" })}</Badge>}
      </div>
    </Link>
  );
}

export default async function Pipeline({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { me } = await getEngine();
  const id = Number((await params).id);
  const sp = await searchParams;
  const job = await myJob(me.id, id);
  if (!job) notFound();
  const cards = await pipelineFor(me.id, id);
  const waiting = job.hire_mode === "sky"
    ? Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_job_applications WHERE job_id = ? AND visible_to_company = 0 AND stage IN ('applied','sky_screening')", [id]))?.n ?? 0)
    : 0;
  const cols: Stage[] = job.hire_mode === "direct" ? (["applied", ...COLUMNS] as Stage[]) : COLUMNS;
  const closed = cards.filter((c) => c.stage === "rejected" || c.stage === "withdrawn");
  return (
    <>
      <PageHeader eyebrow="Hiring" title={job.title} description={`${KIND_LABEL[job.kind as JobKind]} · ${whereLine(job)} · ${job.openings} opening${job.openings === 1 ? "" : "s"}`} actions={
        <>
          <Badge tone={JOB_STATUS_TONE[job.status as JobStatus]}>{job.status}</Badge>
          {job.status === "open" && <Link href={`/opportunities/${job.slug}`} target="_blank" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink"><ExternalLink className="size-4" /> Public page</Link>}
          <Link href={`/engine/hiring/${job.id}/edit`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold hover:border-ink"><Pencil className="size-4" /> Edit</Link>
        </>
      } />
      {sp.live && <p className="mb-4 rounded-2xl bg-ok/10 px-4 py-3 text-[14px] text-ok">Your posting is live on the Opportunities page.</p>}
      {sp.review && <p className="mb-4 rounded-2xl bg-warn/10 px-4 py-3 text-[14px] text-warn">Submitted. Sky checks every posting once, then it goes live and we tell you here.</p>}
      {sp.saved && <p className="mb-4 rounded-2xl bg-brand-50 px-4 py-3 text-[14px] text-brand-700">Draft saved. Publish it when you are ready.</p>}
      {job.status === "pending" && !sp.review && <p className="mb-4 rounded-2xl bg-warn/10 px-4 py-3 text-[14px] text-warn">Waiting for Sky to review this posting. {job.review_note}</p>}
      {job.status === "rejected" && <p className="mb-4 rounded-2xl bg-sale/10 px-4 py-3 text-[14px] text-sale">Sky asked for changes: {job.review_note}</p>}
      <div className="mb-5"><JobStatusButtons id={job.id} status={job.status} action={setJobStatusAction} /></div>
      {job.hire_mode === "sky" && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-[14px]"><ShieldCheck className="size-5 shrink-0 text-brand" /> Sky HR is screening applicants for you. {waiting > 0 ? <span><b>{waiting}</b> {waiting === 1 ? "person is" : "people are"} being reviewed now; strong fits appear in Shortlisted.</span> : "Strong fits appear in Shortlisted."}</p>
      )}
      <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        <div className="grid min-w-[1100px] gap-3" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(200px, 1fr))` }}>
          {cols.map((s) => {
            const list = cards.filter((c) => c.stage === s);
            return (
              <section key={s} className="rounded-3xl bg-mist p-3" aria-label={STAGE_LABEL[s]}>
                <h2 className="mb-2.5 flex items-center justify-between px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-muted">{STAGE_LABEL[s]} <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-ink">{list.length}</span></h2>
                <div className="space-y-2.5">
                  {list.map((c) => <Card key={c.id} c={c} jobId={job.id} />)}
                  {!list.length && <p className="px-1.5 py-6 text-center text-[12.5px] text-faint">No one here</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {closed.length > 0 && (
        <details className="mt-6 rounded-2xl border border-line bg-white p-4">
          <summary className="cursor-pointer text-[14px] font-semibold">Not selected or withdrawn ({closed.length})</summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{closed.map((c) => <li key={c.id}><Card c={c} jobId={job.id} /></li>)}</ul>
        </details>
      )}
    </>
  );
}
