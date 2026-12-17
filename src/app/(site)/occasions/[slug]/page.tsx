import Link from "next/link";
import { notFound } from "next/navigation";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { PageHero } from "@/features/seo/components/Parts";
import { ButtonLink } from "@/components/ui/Button";
import { OccasionWordmark } from "@/components/layout/OccasionWordmark";
import { fmtRange } from "@/features/occasions/calendar";
import { getBySlug, instancesOf, upcoming } from "@/features/occasions/queries";
import { MOTIFS } from "@/features/occasions/art/motifs";

export const revalidate = 3600;
export function generateStaticParams() {
  return []; // built on first visit, then cached
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await getBySlug(slug);
  if (!r || !r.occ.enabled) return buildMetadata({ title: "Occasion", description: "Sky-brand occasions", path: `/occasions/${slug}`, noindex: true });
  return buildMetadata({
    title: `${r.occ.name}: history, dates and the Sky-brand logo`,
    description: (r.occ.history_body ?? r.occ.subline ?? r.occ.name).slice(0, 158),
    path: `/occasions/${slug}`,
    kicker: r.occ.name,
  });
}

export default async function OccasionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await getBySlug(slug);
  if (!r || !r.occ.enabled) notFound();
  const { occ, dates } = r;
  const now = new Date().getFullYear();
  const inst = instancesOf(occ, dates, [now, now + 1, now + 2, now + 3, now + 4]).filter((i) => i.end >= `${now}-01-01`);
  const todayIso = new Date().toISOString().slice(0, 10);
  const year = Number((inst.find((i) => i.end >= todayIso) ?? inst[0])?.start.slice(0, 4)) || now; // the logo shows the year of the coming day
  const next = (await upcoming({ limit: 5 })).filter((e) => e.occ.slug !== slug).slice(0, 3);
  const m = MOTIFS[occ.motif];
  const solemn = occ.tone === "solemn";
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Occasions", path: "/occasions" }, { name: occ.name, path: `/occasions/${slug}` }])} />
      <PageHero eyebrow={occ.region === "global" ? "Occasion · Global" : "Occasion · India"} title={occ.name} intro={occ.subline ?? undefined} crumbs={[{ name: "Home", href: "/" }, { name: "Occasions", href: "/occasions" }, { name: occ.name }]} />
      <div className="wrap grid gap-8 py-10 lg:grid-cols-[1fr_360px]">
        <div className="max-w-3xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid place-items-center rounded-3xl border border-line bg-white px-6 py-12">
              <OccasionWordmark motif={occ.motif} a={occ.color_a} b={occ.color_b} year={year} className="whitespace-nowrap text-[48px] sm:text-[64px]" />
            </div>
            <div className="grid place-items-center rounded-3xl bg-night px-6 py-12">
              <OccasionWordmark motif={occ.motif} a={occ.color_a} b={occ.color_b} year={year} dark className="whitespace-nowrap text-[48px] sm:text-[64px]" />
            </div>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">The Sky-brand logo for {occ.name}{m ? `, a ${m.tone} design` : ""}. {solemn ? "On remembrance days our logo is quiet: no motion, no offers." : "It appears on the site and in the app around the day."}</p>

          {occ.history_title && occ.history_body && (
            <section className="mt-8">
              <h2 className="font-display text-2xl font-bold tracking-tight">{occ.history_title}</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-ink/85">{occ.history_body}</p>
            </section>
          )}

          <section className="mt-8">
            <h2 className="font-display text-xl font-bold tracking-tight">Dates</h2>
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
              {inst.slice(0, 6).map((i) => (
                <li key={i.start} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-[14.5px]">
                  <span className="font-semibold">{fmtRange(i.start, i.end)}</span>
                  {i.note && <span className="text-[12.5px] text-muted">{i.note}</span>}
                </li>
              ))}
            </ul>
            {occ.fixed_month == null && <p className="mt-2 text-[12.5px] text-muted">This day follows the lunar or solar calendar, so these dates are estimates for Delhi and can differ by a day where you are.</p>}
          </section>

          <div className="mt-8 flex flex-wrap gap-3">
            {occ.cta_label && occ.cta_href && !solemn && <ButtonLink href={occ.cta_href} arrow>{occ.cta_label}</ButtonLink>}
            <ButtonLink href={`/?occasion=${occ.slug}`} variant="outline">See it on the site</ButtonLink>
          </div>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-white p-5">
            <p className="font-display text-lg font-bold">Coming up</p>
            <ul className="mt-3 space-y-2.5 text-[14px]">
              {next.map((e) => (
                <li key={`${e.occ.slug}-${e.start}`} className="flex items-baseline justify-between gap-3">
                  <Link href={`/occasions/${e.occ.slug}`} className="font-medium text-brand hover:underline">{e.occ.name}</Link>
                  <span className="shrink-0 text-[12.5px] text-muted">{fmtRange(e.start, e.end)}</span>
                </li>
              ))}
            </ul>
            <Link href="/occasions" className="mt-4 block text-[13px] font-semibold text-brand">Full calendar →</Link>
          </div>
        </aside>
      </div>
    </>
  );
}
