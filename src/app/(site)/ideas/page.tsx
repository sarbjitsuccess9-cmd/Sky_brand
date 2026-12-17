import Link from "next/link";
import { ArrowRight, Compass, Lightbulb, Rocket } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { AUDIENCES, getIdeaHub, listIdeas } from "@/features/intent/queries";
import { Kicker, Lane, Masthead } from "@/components/ui/Editorial";
import { Img } from "@/components/ui/Bits";
import { TypeCard } from "@/features/business/components/TypeCard";
import { formatInvestment, MODE_LABEL } from "@/features/business/format";

export const metadata = buildMetadata({
  title: "Business ideas you can start in India — by budget and style of work",
  description: "Browse business ideas by how much money you have and how you want to work: start small, work online, serve your neighbourhood or make a bigger bet. Each idea shows costs, licences and first steps.",
  path: "/ideas",
  kicker: "Business ideas",
});

// /ideas — editorial hub over the business-type playbooks (sky_business_types). Static + ISR: no per-visitor data.
export default async function IdeasPage() {
  const [hub, ideas] = await Promise.all([getIdeaHub(), listIdeas()]);
  const groups = AUDIENCES.map((a) => ({ ...a, items: ideas.filter((i) => i.audience === a.key) })).filter((g) => g.items.length);
  const cover = hub.cover;
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Business ideas", path: "/ideas" }]), itemListLd("Business ideas", [...ideas.map((i) => ({ name: i.title, path: `/ideas/${i.slug}` })), ...hub.lanes.flatMap((l) => l.items).map((t) => ({ name: t.name, path: `/business/${t.slug}` }))].slice(0, 40))]} />
      <Masthead
        kicker={hub.total ? `${hub.total} ideas · ${hub.sectors.length} sectors` : "Business ideas"}
        title="Ideas worth"
        accent="starting."
        lede="Every idea comes with what it costs, the paperwork it needs and the first steps — so you can compare before you commit a rupee."
        actions={
          <>
            <a href="#small" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition hover:bg-glow"><Compass className="size-4" /> Start browsing</a>
            <Link href="/start" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-[15px] font-semibold transition hover:border-white">I already have an idea <ArrowRight className="size-4" /></Link>
          </>
        }
        aside={
          cover && (
            <Link href={`/business/${cover.slug}`} className="group relative isolate hidden aspect-[5/4] overflow-hidden rounded-[28px] lg:block">
              <Img src={cover.image} alt="" className="absolute inset-0 -z-10 size-full transition duration-[1.6s] group-hover:scale-105" loading="eager" />
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
              <span className="absolute inset-x-6 bottom-6 text-white">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/70">Cover idea · {cover.sector_name}</span>
                <span className="mt-2 block font-display text-3xl font-bold leading-tight">{cover.name}</span>
                <span className="mt-2 block text-sm text-white/75">{formatInvestment(cover.investment_min, cover.investment_max)} · {MODE_LABEL[cover.mode]}</span>
              </span>
            </Link>
          )
        }
      />

      {hub.lanes.length === 0 ? (
        <section className="wrap mag-section">
          <div className="rounded-3xl border border-dashed border-line p-10 text-center">
            <Lightbulb className="mx-auto size-8 text-brand" />
            <p className="mt-3 font-display text-2xl font-bold">Ideas are on their way.</p>
            <p className="mx-auto mt-2 max-w-md text-muted">We&apos;re adding new playbooks. In the meantime you can open a store for your own idea.</p>
            <Link href="/start" className="mt-5 inline-flex h-11 items-center rounded-full bg-brand px-6 text-sm font-semibold text-white">Start with my idea</Link>
          </div>
        </section>
      ) : (
        <div className="wrap mag-flow py-14 sm:py-20">
          {hub.lanes.map((l, i) => (
            <section key={l.id} id={l.id} className="scroll-mt-28">
              <Lane n={String(i + 1).padStart(2, "0")} kicker="Ideas by budget and style" title={l.title} accent={l.accent} lede={l.lede} href="/business#directory" hrefLabel="Full directory" />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
                {l.items.map((t) => (
                  <TypeCard key={t.slug} t={t} />
                ))}
              </div>
            </section>
          ))}

          {groups.length > 0 && (
            <section id="step-by-step" className="scroll-mt-28">
              <Lane n={String(hub.lanes.length + 1).padStart(2, "0")} kicker="Written for you" title="Ideas, step by" accent="step." lede="Each idea names what it costs, how much time it takes and the first three things to do this week." />
              <nav aria-label="Idea groups" className="no-scrollbar -mt-4 mb-8 flex gap-2 overflow-x-auto">
                {groups.map((g) => <a key={g.key} href={`#aud-${g.key}`} className="inline-flex h-9 shrink-0 items-center rounded-full bg-mist px-4 text-[13px] font-semibold text-ink/80 transition hover:bg-brand hover:text-white">{g.label}</a>)}
              </nav>
              <div className="space-y-14">
                {groups.map((g) => (
                  <div key={g.key} id={`aud-${g.key}`} className="scroll-mt-28">
                    <h3 className="font-display text-2xl font-bold tracking-tight">{g.label} <span className="text-[14px] font-normal text-muted">· {g.blurb}</span></h3>
                    <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
                      {g.items.map((i) => (
                        <li key={i.slug}>
                          <Link href={`/ideas/${i.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition duration-300 hover:-translate-y-1 hover:shadow-lift">
                            <span className="relative block aspect-[16/10] overflow-hidden bg-mist"><Img src={i.image} alt="" className="size-full transition duration-[1.2s] group-hover:scale-105" /></span>
                            <span className="flex flex-1 flex-col p-5">
                              <span className="font-display text-[18px] font-bold leading-tight tracking-tight">{i.title}</span>
                              <span className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-muted">{i.summary}</span>
                              <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-[12px] text-muted">
                                <span className="font-semibold text-ink">{formatInvestment(i.investment_min, i.investment_max)}</span>
                                {i.effort && <span className="capitalize">{i.effort.replace("-", " ")}</span>}
                                <span className="ml-auto inline-flex items-center gap-1 font-semibold text-brand">Read <ArrowRight className="size-3.5 transition group-hover:translate-x-1" /></span>
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <Lane n={String(hub.lanes.length + (groups.length ? 2 : 1)).padStart(2, "0")} kicker="By sector" title="Or browse by" accent="industry." lede="Every sector lists its ideas, the storefront design that suits it and the marketplace categories it sells into." />
            <ul className="flex flex-wrap gap-2.5">
              {hub.sectors.map((s) => (
                <li key={s.slug}>
                  <Link href={`/business/sector/${s.slug}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-[14px] font-semibold transition hover:border-brand hover:text-brand">
                    {s.name} <span className="text-[12px] font-normal text-faint">{s.type_count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-[28px] bg-mist p-7 sm:p-12">
            <Kicker>Next step</Kicker>
            <h2 className="mag-title mt-4 max-w-2xl">Found one? <span className="mag-accent">Open the store tonight.</span></h2>
            <p className="mag-lede mt-4 max-w-xl text-muted">Pick the idea, let the Business Engine set up the store, then add the courses and experts that make it real.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/start" className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-white shadow-glow transition hover:bg-brand-600"><Rocket className="size-4" /> Start your business</Link>
              <Link href="/services" className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-white px-6 text-[15px] font-semibold transition hover:border-brand">Hire help <ArrowRight className="size-4" /></Link>
              <Link href="/learn" className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-white px-6 text-[15px] font-semibold transition hover:border-brand">Learn first</Link>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

// Public page: built once and shared (ISR), refreshed every 10 minutes. No cookies()/headers().
export const revalidate = 600;
