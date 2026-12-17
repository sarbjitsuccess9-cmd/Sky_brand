import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Briefcase, CalendarDays, MapPin, ShieldCheck, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { ApplyBox } from "@/features/opportunities/components/ApplyBox";
import { CompanyMark, JobCardView } from "@/features/opportunities/components/JobCardView";
import { jobPostingLd, ldScript } from "@/features/opportunities/jsonld";
import { getPublicJob, relatedJobs } from "@/features/opportunities/queries";
import { CATEGORY_LABEL, KIND_LABEL, payLine, whereLine, type JobCard, type JobKind } from "@/features/opportunities/types";

export const revalidate = 120;
export function generateStaticParams() { return []; } // built on first visit, then cached

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const j = await getPublicJob((await params).slug);
  if (!j) return { title: "Opportunity not found", robots: { index: false } };
  const where = whereLine(j);
  const title = `${j.title} at ${j.company_name}${j.location_mode === "remote" ? " (remote)" : j.city ? ` in ${j.city}` : ""}`;
  const description = (j.summary || j.description).replace(/\s+/g, " ").slice(0, 155);
  return { title, description, alternates: { canonical: `/opportunities/${j.slug}` }, robots: j.live ? undefined : { index: false }, openGraph: { title, description: `${where}. ${description}`.slice(0, 200), url: `${env.appUrl}/opportunities/${j.slug}` } };
}

const Block = ({ title, text }: { title: string; text: string | null }) =>
  text ? (
    <section>
      <h2 className="font-display text-[22px] font-bold tracking-[-0.02em]">{title}</h2>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink/85">{text}</p>
    </section>
  ) : null;

export default async function JobPage({ params }: { params: Promise<{ slug: string }> }) {
  const job = await getPublicJob((await params).slug);
  if (!job) notFound();
  const related = job.live ? await relatedJobs(job) : [];
  const ld = jobPostingLd(job);
  const pay = payLine(job);
  const pool = job.category === "talent-pool";
  const skills = (job.skills ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <div className="pb-24">
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={ldScript(ld)} />}
      <section className="border-b border-line bg-gradient-to-b from-brand-50/60 to-white">
        <div className="wrap py-8 sm:py-12">
          <nav className="mb-5 text-[12.5px] text-muted" aria-label="Breadcrumb"><Link href="/opportunities" className="hover:text-ink">Opportunities</Link> / {CATEGORY_LABEL[job.category] ?? "Other"}</nav>
          <div className="flex items-start gap-4">
            <CompanyMark name={job.company_name} logo={job.company_logo} />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[14px] font-medium text-ink/80">{job.company_name} {job.owner_kind === "sky" && <BadgeCheck className="size-4 text-brand" aria-label="Posted by Sky Brand" />}</p>
              <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-5xl">{job.title}</h1>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge tone="brand">{pool ? "Open application" : KIND_LABEL[job.kind as JobKind]}</Badge>
            <Badge tone="muted"><MapPin className="size-3" /> {whereLine(job)}</Badge>
            {pay && <Badge tone="muted"><Wallet className="size-3" /> {pay}</Badge>}
            {job.experience_min > 0 && <Badge tone="muted"><Briefcase className="size-3" /> {job.experience_min}+ years</Badge>}
            {job.openings > 1 && <Badge tone="muted"><Users className="size-3" /> {job.openings} openings</Badge>}
            {job.apply_by && <Badge tone="muted"><CalendarDays className="size-3" /> Apply by {formatDate(job.apply_by)}</Badge>}
            {job.hire_mode === "sky" && job.owner_kind === "entrepreneur" && <Badge tone="ok"><ShieldCheck className="size-3" /> Screened by Sky HR</Badge>}
          </div>
          {!job.live && <p className="mt-5 rounded-2xl bg-warn/10 px-4 py-3 text-[14px] text-warn">This role is not taking applications right now. <Link href="/opportunities" className="font-semibold underline">See open roles</Link>.</p>}
        </div>
      </section>

      <div className="wrap mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
        <article className="min-w-0 space-y-8">
          {job.summary && <p className="text-[18px] font-medium leading-snug text-ink">{job.summary}</p>}
          <Block title={pool ? "About this open application" : "About the role"} text={job.description} />
          <Block title="What we are looking for" text={job.requirements} />
          {skills.length > 0 && (
            <section>
              <h2 className="font-display text-[22px] font-bold tracking-[-0.02em]">Skills</h2>
              <ul className="mt-3 flex flex-wrap gap-2">{skills.map((s) => <li key={s} className="rounded-full bg-mist px-3 py-1 text-[13px] font-medium">{s}</li>)}</ul>
            </section>
          )}
          <Block title="Perks and benefits" text={job.perks} />
          {job.hire_mode === "sky" && (
            <section className="rounded-3xl bg-brand-50 p-5 text-[14px]">
              <p className="flex items-center gap-2 font-display text-[17px] font-bold"><ShieldCheck className="size-5 text-brand" /> How hiring works here</p>
              <p className="mt-1.5 text-ink/80">Sky HR reads every application first. Strong fits are shared with {job.owner_kind === "sky" ? "the Sky team" : job.company_name}, who then run their interview rounds. You can follow each step and message the team from your private page.</p>
            </section>
          )}
        </article>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          {job.live ? <ApplyBox jobId={job.id} title={job.title} company={job.company_name} hireMode={job.hire_mode} ownerKind={job.owner_kind} flagship={pool} /> : (
            <div className="rounded-3xl border border-line bg-white p-6 text-center"><p className="font-display text-lg font-bold">Applications are closed</p><Link href="/opportunities" className="mt-3 inline-flex h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white">Find another role</Link></div>
          )}
          <p className="mt-3 text-center text-[12px] text-muted">Never pay anyone to get a job. Sky Brand and its hiring partners never ask for money to apply. <Link href="/support" className="underline">Report a posting</Link></p>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="wrap mt-16">
          <h2 className="font-display text-[26px] font-bold tracking-[-0.03em]">More roles you may like</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">{related.map((r: JobCard) => <JobCardView key={r.id} job={r} />)}</ul>
        </section>
      )}
    </div>
  );
}
