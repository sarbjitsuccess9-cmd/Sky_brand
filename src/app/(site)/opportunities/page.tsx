import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, ClipboardCheck, Handshake, Search, ShieldCheck, Sparkles } from "lucide-react";
import { JobExplorer } from "@/features/opportunities/components/JobExplorer";
import { ldScript, listLd } from "@/features/opportunities/jsonld";
import { listOpenJobs } from "@/features/opportunities/queries";

// Cached and shared (ISR). Filtering happens in the browser; "my applications" lives on /opportunities/mine.
export const revalidate = 120;

export const metadata: Metadata = {
  title: "Jobs, internships and freelance work",
  description: "Open roles from Sky Brand and from growing Indian businesses: jobs, internships, freelance work and gigs. Apply in minutes, get screened by Sky HR and follow every step.",
  alternates: { canonical: "/opportunities" },
  openGraph: { title: "Opportunities at Sky Brand", description: "Jobs, internships, freelance work and gigs with growing Indian businesses." },
};

const STEPS = [
  { icon: Search, t: "Find a role that fits", b: "Filter by type, city, remote work, category or company. Every posting shows pay when the company shares it." },
  { icon: ShieldCheck, t: "Sky HR screens first", b: "On roles marked “Screened by Sky HR”, our team reviews your application and only shares strong fits. No spam to your inbox." },
  { icon: ClipboardCheck, t: "Follow it live", b: "See where you stand, get interview times and message the team. No account is needed; sign in if you want it all in one place." },
];

export default async function OpportunitiesPage() {
  const jobs = await listOpenJobs();
  const real = jobs.filter((j) => j.category !== "talent-pool");
  const companies = new Set(real.map((j) => j.company_name)).size;
  return (
    <div className="pb-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={ldScript(listLd(jobs))} />
      <section className="relative isolate overflow-hidden bg-night text-white">
        <div className="absolute -left-32 top-0 size-[460px] rounded-full bg-brand/30 blur-[130px]" aria-hidden />
        <div className="absolute -right-24 bottom-0 size-[380px] rounded-full bg-glow/20 blur-[130px]" aria-hidden />
        <div className="wrap relative py-14 sm:py-20">
          <p className="eyebrow text-glow">Opportunities</p>
          <h1 className="mt-3 max-w-3xl font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-6xl">
            Work with the businesses <span className="font-serif font-normal italic tracking-normal text-glow">building</span> India.
          </h1>
          <p className="mt-5 max-w-2xl text-[16px] text-white/75 sm:text-lg">Jobs, internships, freelance work and gigs from Sky Brand and from entrepreneurs who are growing right now. Apply once, be seen by a real HR team.</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href="#roles" className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-white shadow-glow hover:bg-brand-600">Browse open roles <ArrowRight className="size-4" /></a>
            <Link href="/engine/hiring" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-[15px] font-semibold text-white hover:bg-white/10"><Building2 className="size-4" /> I want to hire</Link>
          </div>
          <dl className="mt-10 grid max-w-xl grid-cols-3 gap-4 text-sm">
            <div><dt className="text-white/55">Open roles</dt><dd className="font-display text-3xl font-bold">{real.length}</dd></div>
            <div><dt className="text-white/55">Hiring companies</dt><dd className="font-display text-3xl font-bold">{companies}</dd></div>
            <div><dt className="text-white/55">Apply with</dt><dd className="font-display text-3xl font-bold">No signup</dd></div>
          </dl>
        </div>
      </section>

      <div className="wrap mt-10"><JobExplorer jobs={jobs} /></div>

      <section className="wrap mt-16">
        <div className="mb-8 max-w-2xl">
          <p className="eyebrow text-brand">How it works</p>
          <h2 className="mt-2 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] sm:text-4xl">Three steps, nobody left guessing</h2>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.t} className="rounded-3xl border border-line bg-white p-6">
              <span className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand"><s.icon className="size-5" /></span>
              <p className="mt-4 text-[12px] font-semibold uppercase tracking-wider text-faint">Step {i + 1}</p>
              <h3 className="mt-1 font-display text-xl font-bold tracking-tight">{s.t}</h3>
              <p className="mt-2 text-[14px] text-muted">{s.b}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap mt-14">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink p-8 text-white sm:p-12">
          <div className="absolute -right-16 -top-16 size-72 rounded-full bg-brand/40 blur-[90px]" aria-hidden />
          <div className="relative grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="eyebrow text-glow"><Handshake className="mr-1.5 inline size-4" /> For entrepreneurs</p>
              <h2 className="mt-2 max-w-xl font-display text-[28px] font-bold leading-tight tracking-[-0.03em] sm:text-4xl">Need a person? Post the role from your Business Engine.</h2>
              <p className="mt-3 max-w-xl text-[15px] text-white/70">Choose <b className="text-white">Hire through Sky</b> and our HR team screens every applicant before you see them, or go <b className="text-white">Direct</b> and run it yourself. Pipeline, interviews and messages are included.</p>
            </div>
            <Link href="/engine/hiring" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink hover:bg-white/90"><Sparkles className="size-4 text-brand" /> Start hiring</Link>
          </div>
        </div>
      </section>
      <p className="wrap mt-8 text-center text-[13px] text-muted">Already applied? <Link href="/opportunities/mine" className="font-semibold text-brand">My applications</Link> · Applied as a guest? <Link href="/opportunities/track" className="font-semibold text-brand">Get your private link</Link></p>
    </div>
  );
}
