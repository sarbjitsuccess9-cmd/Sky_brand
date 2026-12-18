import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { getCompetitor, listCompetitors, listFacts } from "@/features/seo/queries";
import { Crumbs, FaqList, PageHero } from "@/features/seo/components/Parts";
import { COMPARE_DISCLAIMER } from "@/features/seo/components/CompareParts";
import { COMPARE_NOTE, SKY_CAPABILITIES, extraFor } from "@/features/seo/compareContent";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { absUrl } from "@/features/seo/site";
import { ButtonLink } from "@/components/ui/Button";
import { formatDate, formatINR } from "@/lib/format";
import { listEnginePlans } from "@/features/home/plans";

type P = { params: Promise<{ competitor: string }> };

export async function generateMetadata({ params }: P) {
  const c = await getCompetitor((await params).competitor);
  if (!c) return { title: "Not found", robots: { index: false } };
  const x = extraFor(c.slug);
  return buildMetadata({
    title: `Sky Brand vs ${c.name}: what's the difference?`,
    description: `A fair comparison of Sky Brand and ${c.name} (${x.descriptor.toLowerCase()}): what each is built for, who each suits, when ${c.name} may fit better, and how to use both.`,
    path: `/compare/${c.slug}`, kicker: "Comparison",
  });
}

export default async function ComparePage({ params }: P) {
  const slug = (await params).competitor;
  const c = await getCompetitor(slug);
  if (!c) notFound();
  const [facts, others, plans] = await Promise.all([listFacts(c.id), listCompetitors(), listEnginePlans()]);
  const x = extraFor(c.slug);
  const paid = plans.filter((p) => !p.contact_only && p.plan_price > 0);
  const from = paid.length ? Math.min(...paid.map((p) => p.plan_price)) : null;
  const reviewed = c.reviewed_on ? formatDate(c.reviewed_on, { month: "long", year: "numeric" }) : "not yet reviewed";
  const check = `Check ${c.name}'s own site for its current offering.`;
  const rows: [string, string, string][] = [
    ["What it is", "A marketplace plus a business-building platform: your own storefront and a back office, with the marketplace as one more channel.", `${x.descriptor}. ${x.about}`],
    ["Mainly used for", "Building and running your own brand: store, orders, invoices, books, funding, learning and lead tools.", x.usedFor.join("; ") + "."],
    ["Your own branded online store", "Yes — a themed storefront at your Sky Brand address, also listed in the stores directory.", check],
    ["Back office: orders, invoices, books", "Business Engine: orders and customers; GST invoices on Ignite and above; finance books with GST and TDS tracking.", check],
    ["Learning, experts and documents help", "Sky Academy courses and degrees, bookable experts, webinars, and documents filed on plans.", check],
    ["Pricing", from ? `Business Engine plans from ${formatINR(from)} per month plus GST — see the pricing page.` : "See the pricing page.", `See ${c.name}'s own site for its current pricing.`],
    ["May suit", "Founders and sellers who want a brand they own, with tools and guidance to run it.", x.suits],
  ];
  const faqs = x.faqs;
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Compare", path: "/compare" }, { name: `Sky Brand vs ${c.name}`, path: `/compare/${c.slug}` }]),
        { "@context": "https://schema.org", "@type": "WebPage", name: `Sky Brand vs ${c.name}`, url: absUrl(`/compare/${c.slug}`), inLanguage: "en-IN", dateModified: c.reviewed_on ?? undefined, isPartOf: { "@id": `${absUrl("/")}#website` } },
        faqLd(faqs),
      ].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow={`Compare · last reviewed ${reviewed}`} title={`Sky Brand vs ${c.name}`} accent="what's the difference?" intro={`${c.name} and Sky Brand solve different problems for a business. Here is where each fits, so you can choose — or use both.`} crumbs={[{ name: "Home", href: "/" }, { name: "Compare", href: "/compare" }, { name: c.name }]} />
      <div className="wrap grid grid-cols-1 gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 max-w-3xl">
          <h2 className="font-display text-2xl font-bold">What is {c.name}?</h2>
          <p className="mt-3 text-[16px] leading-relaxed text-ink/85">{x.about}</p>
          <h2 className="mt-8 font-display text-2xl font-bold">At a glance</h2>
          <div className="relative mt-4 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[620px] text-left text-[14px]">
              <caption className="sr-only">Sky Brand compared with {c.name}</caption>
              <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr><th scope="col" className="px-4 py-2.5"><span className="sr-only">Topic</span></th><th scope="col" className="px-4 py-2.5">Sky Brand</th><th scope="col" className="px-4 py-2.5">{c.name} (as publicly described)</th></tr></thead>
              <tbody className="[&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:py-3 [&_th]:align-top [&_tr]:border-t [&_tr]:border-line">
                {rows.map(([k, a, b]) => <tr key={k}><th scope="row" className="font-semibold">{k}</th><td>{a}</td><td>{b}</td></tr>)}
              </tbody>
            </table>
          </div>
          <h2 className="mt-10 font-display text-2xl font-bold">When {c.name} may fit better</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed text-ink/85 marker:text-brand">{x.fitsBetter.map((t) => <li key={t}>{t}</li>)}</ul>
          <h2 className="mt-8 font-display text-2xl font-bold">When Sky Brand may fit better</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed text-ink/85 marker:text-brand">{x.skyFits.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="mt-4 text-[15px] leading-relaxed text-ink/85">Many businesses use a directory or marketplace <em>and</em> their own storefront — they are not mutually exclusive.</p>
          <h2 className="mt-10 font-display text-2xl font-bold">What Sky Brand includes</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {SKY_CAPABILITIES.map((f) => <li key={f.label} className="flex gap-2 rounded-xl border border-line bg-white p-3 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden /><span><Link href={f.href} className="font-semibold text-ink hover:text-brand">{f.label}</Link>{f.plan && <span className="ml-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand">{f.plan}</span>}<span className="block text-muted">{f.text}</span></span></li>)}
          </ul>
          <p className="mt-3 text-[13px] text-muted">Check {c.name}&apos;s current plans for any equivalents — features and pricing on both sides change.</p>
          <FaqList heading={`Sky Brand and ${c.name}: common questions`} items={faqs.map((f) => ({ q: f.q, a: <p>{f.a}</p> }))} />
          {facts.length > 0 && (
            <details className="mt-8 rounded-2xl border border-line bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold">Sources and review status for statements about {c.name}</summary>
              <ul className="mt-3 space-y-2 text-[13px] text-muted">{facts.map((f) => <li key={f.id}>{f.claim} — {f.source_url ? <a href={f.source_url} rel="noopener nofollow" target="_blank" className="text-brand">source</a> : f.source_note || "public description"}{f.status === "verified" && f.verified_on ? ` · checked ${formatDate(f.verified_on)}` : ""}</li>)}</ul>
            </details>
          )}
          <p className="mt-8 rounded-xl bg-mist p-4 text-[12px] leading-relaxed text-muted"><strong className="font-semibold text-ink/80">{COMPARE_NOTE}</strong> {COMPARE_DISCLAIMER.replace("<date>", reviewed)}</p>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl bg-night p-5 text-white"><p className="font-display text-lg font-bold">Own your brand</p><p className="mt-1 text-sm text-white/70">See plans and prices first, or start and see your storefront live tonight.</p><ButtonLink href="/start" arrow className="mt-4 w-full justify-center">Start your business</ButtonLink><Link href="/pricing" className="mt-3 block text-center text-sm font-semibold text-glow hover:underline">See pricing</Link></div>
          <div className="rounded-2xl border border-line bg-white p-4"><p className="eyebrow mb-2 text-muted">Other comparisons</p><ul className="space-y-1.5 text-sm">{others.filter((o) => o.slug !== c.slug).map((o) => <li key={o.slug}><Link className="text-brand hover:underline" href={`/compare/${o.slug}`}>Sky Brand vs {o.name}</Link></li>)}<li><Link className="text-brand hover:underline" href="/why-sky-brand">Why Sky Brand</Link></li></ul></div>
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
