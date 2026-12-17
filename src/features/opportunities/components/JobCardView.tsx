import Link from "next/link";
import { BadgeCheck, Briefcase, Clock, MapPin, ShieldCheck, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { CATEGORY_LABEL, KIND_LABEL, payLine, whereLine, type JobCard } from "../types";

const postedOn = (v: string) => new Date(`${v.replace(" ", "T")}+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function CompanyMark({ name, logo }: { name: string; logo: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (logo) return <img src={logo} alt="" className="size-11 shrink-0 rounded-xl border border-line bg-white object-cover" loading="lazy" />;
  return <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 font-display text-lg font-bold text-brand" aria-hidden>{name.trim().charAt(0).toUpperCase() || "S"}</span>;
}

export function JobCardView({ job }: { job: JobCard }) {
  const pay = payLine(job);
  const pool = job.category === "talent-pool";
  return (
    <li>
      <Link href={`/opportunities/${job.slug}`} className="group flex h-full flex-col rounded-3xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lift">
        <div className="flex items-start gap-3.5">
          <CompanyMark name={job.company_name} logo={job.company_logo} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-1.5 text-[12.5px] text-muted">
              <span className="truncate font-medium text-ink/80">{job.company_name}</span>
              {job.owner_kind === "sky" && <BadgeCheck className="size-3.5 text-brand" aria-label="Posted by Sky Brand" />}
            </p>
            <h3 className="mt-0.5 font-display text-[18px] font-bold leading-snug tracking-[-0.02em] group-hover:text-brand">{job.title}</h3>
          </div>
          {job.is_featured ? <Badge tone="gold">Featured</Badge> : null}
        </div>
        {job.summary && <p className="mt-3 line-clamp-2 text-[13.5px] text-muted">{job.summary}</p>}
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Badge tone="brand">{pool ? "Open application" : KIND_LABEL[job.kind]}</Badge>
          <Badge tone="muted"><MapPin className="size-3" /> {whereLine(job)}</Badge>
          {pay && <Badge tone="muted"><Wallet className="size-3" /> {pay}</Badge>}
          {job.experience_min > 0 && <Badge tone="muted"><Briefcase className="size-3" /> {job.experience_min}+ yrs</Badge>}
          {job.hire_mode === "sky" && job.owner_kind === "entrepreneur" && <Badge tone="ok"><ShieldCheck className="size-3" /> Screened by Sky HR</Badge>}
        </div>
        <p className="mt-auto flex items-center gap-3 pt-4 text-[12px] text-faint">
          <span>{CATEGORY_LABEL[job.category] ?? "Other"}</span>
          {job.posted_at && <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {postedOn(job.posted_at)}</span>}
        </p>
      </Link>
    </li>
  );
}
