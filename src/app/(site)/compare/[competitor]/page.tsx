import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { getCompetitor, listCompetitors, listFacts } from "@/features/seo/queries";
import { Crumbs, PageHero } from "@/features/seo/components/Parts";
import { COMPARE_DISCLAIMER, SKY_FEATURES } from "@/features/seo/components/CompareParts";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { Md } from "@/features/seo/markdown";
import { ButtonLink } from "@/components/ui/Button";
import { formatDate } from "@/lib/format";

type P = { params: Promise<{ competitor: string }> };

export async function generateMetadata({ params }: P) {
  const c = await getCompetitor((await params).competitor);
  if (!c) return { title: "Not found", robots: { index: false } };
  return buildMetadata({
    title: `Sky Brand vs ${c.name}: what's the difference?`,
    description: `A factual comparison of Sky Brand and ${c.name} — what each is built for, how selling works, and who each suits. Information about ${c.name} is from public descriptions.`,
    path: `/compare/${c.slug}`, kicker: "Comparison",
  });
}

export default async function ComparePage({ params }: P) {
  const slug = (await params).competitor;
  const c = await getCompetitor(slug);
  if (!c) notFound();
  const [facts, others] = await Promise.all([listFacts(c.id), listCompetitors()]);
  const reviewed = c.reviewed_on ? formatDate(c.reviewed_on, { month: "long", year: "numeric" }) : "not yet reviewed";
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Compare", path: "/compare" }, { name: `Sky Brand vs ${c.name}`, path: `/compare/${c.slug}` }]), { "@context": "https://schema.org", "@type": "WebPage", name: `Sky Brand vs ${c.name}`, dateModified: c.reviewed_on ?? undefined }]} />
      <PageHero eyebrow={`Compare · last reviewed ${reviewed}`} title={`Sky Brand vs ${c.name}`} accent="what's the difference?" intro={`${c.name} and Sky Brand solve different problems for a business. Here is where each fits, so you can choose — or use both.`} crumbs={[{ name: "Home", href: "/" }, { name: "Compare", href: "/compare" }, { name: c.name }]} />
      <div className="wrap grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold">What is {c.name}?</h2>
          <Md source={c.intro} />
          <h2 className="mt-8 font-display text-2xl font-bold">How selling generally works there</h2>
          <Md source={c.model_text} />
          <h2 className="mt-8 font-display text-2xl font-bold">At a glance</h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[560px] text-left text-[14px]">
              <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr><th className="px-4 py-2.5"> </th><th className="px-4 py-2.5">Sky Brand</th><th className="px-4 py-2.5">{c.name} (as publicly described)</th></tr></thead>
              <tbody className="[&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_tr]:border-t [&_tr]:border-line">
                <tr><td className="font-semibold">Built for</td><td>Building and running your own brand: storefront, back office, learning and growth tools, plus a marketplace.</td><td>{c.kind}</td></tr>
                <tr><td className="font-semibold">Where your business lives</td><td>Your own branded storefront at your Sky Brand address, listed in the marketplace too.</td><td>Mainly a profile or listing inside the platform (options vary by plan).</td></tr>
                <tr><td className="font-semibold">Enquiries</td><td>Enquiries on your storefront go to you, the store owner.</td><td>Depends on the platform&apos;s own lead model — see how they describe it.</td></tr>
                <tr><td className="font-semibold">Best for</td><td>Founders who want a brand they own, with tools and guidance to run it.</td><td>{c.best_for}</td></tr>
              </tbody>
            </table>
          </div>
          <h2 className="mt-8 font-display text-2xl font-bold">What Sky Brand includes</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {SKY_FEATURES.map((f) => <li key={f.label} className="flex gap-2 rounded-xl border border-line bg-white p-3 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-ok" /><span><Link href={f.href} className="font-semibold text-ink hover:text-brand">{f.label}</Link><span className="block text-muted">{f.text}</span></span></li>)}
          </ul>
          <p className="mt-3 text-[13px] text-muted">Check {c.name}&apos;s current plans for any equivalents — features and pricing on both sides change.</p>
          {c.sky_better.length > 0 && (<><h2 className="mt-8 font-display text-2xl font-bold">Where Sky Brand differs</h2><ul className="mt-3 list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed text-ink/85 marker:text-brand">{c.sky_better.map((t) => <li key={t}>{t}</li>)}</ul></>)}
          <h2 className="mt-8 font-display text-2xl font-bold">Who should pick what</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed text-ink/85 marker:text-brand">
            <li><strong>{c.name}</strong> may suit you if {c.best_for?.toLowerCase().replace(/^.*?(if|when) /, "") || "you mainly want to be listed where its audience already searches"}.</li>
            <li><strong>Sky Brand</strong> may suit you if you want your own brand, storefront and back office, with learning, documents help, funding and network tools alongside.</li>
            <li>Many businesses use a directory <em>and</em> their own storefront — they are not mutually exclusive.</li>
          </ul>
          {facts.length > 0 && (
            <details className="mt-8 rounded-2xl border border-line bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold">Sources and review status for statements about {c.name}</summary>
              <ul className="mt-3 space-y-2 text-[13px] text-muted">{facts.map((f) => <li key={f.id}>{f.claim} — {f.source_url ? <a href={f.source_url} rel="noopener nofollow" target="_blank" className="text-brand">source</a> : f.source_note || "public description"}{f.status === "verified" && f.verified_on ? ` · checked ${formatDate(f.verified_on)}` : ""}</li>)}</ul>
            </details>
          )}
          <p className="mt-8 rounded-xl bg-mist p-4 text-[12px] leading-relaxed text-muted">{COMPARE_DISCLAIMER.replace("<date>", reviewed)}</p>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-night p-5 text-white"><p className="font-display text-lg font-bold">Own your brand</p><p className="mt-1 text-sm text-white/70">Start free for the trial period and see your storefront live tonight.</p><ButtonLink href="/start" arrow className="mt-4 w-full justify-center">Start your business</ButtonLink></div>
          <div className="rounded-2xl border border-line bg-white p-4"><p className="eyebrow mb-2 text-muted">Other comparisons</p><ul className="space-y-1.5 text-sm">{others.filter((o) => o.slug !== c.slug).map((o) => <li key={o.slug}><Link className="text-brand hover:underline" href={`/compare/${o.slug}`}>Sky Brand vs {o.name}</Link></li>)}</ul></div>
        </aside>
      </div>
      <div className="wrap pb-8"><Crumbs items={[{ name: "Home", href: "/" }, { name: "Compare", href: "/compare" }, { name: c.name }]} /></div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
export function generateStaticParams() {
  return []; // nothing at build time (no database needed); each page is generated on its first visit, then cached
}
