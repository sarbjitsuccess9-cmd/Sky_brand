import Link from "next/link";
import { Check, X } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { listCompetitors } from "@/features/seo/queries";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { COMPARE_NOTE, SKY_CAPABILITIES, WHY_NOT, WHY_REASONS, extraFor } from "@/features/seo/compareContent";
import { COMPARE_DISCLAIMER } from "@/features/seo/components/CompareParts";
import { listEnginePlans } from "@/features/home/plans";
import { lowestPlanPrice } from "@/features/seo/pricingLd";
import { absUrl } from "@/features/seo/site";
import { ButtonLink } from "@/components/ui/Button";
import { formatINR } from "@/lib/format";

export const metadata = buildMetadata({
  title: "Why Sky Brand: a store you own plus the tools to run it",
  description: "What Sky Brand gives founders and sellers beyond a directory listing — your own storefront, a back office, learning, funding and experts — and when another platform fits better.",
  path: "/why-sky-brand",
  kicker: "Why Sky Brand",
});

const FAQ = [
  { q: "Why use Sky Brand instead of only a directory listing?", a: "A listing helps people find you. Sky Brand also gives you a branded storefront you own and a back office to run the business — orders, invoices, books, documents help, funding and learning — so the same account that gets you seen also helps you operate. If a listing is all you need, a directory may be enough." },
  { q: "Is Sky Brand a replacement for IndiaMART, JustDial, TradeIndia or ExportersIndia?", a: "For some needs, partly; for others, no. Those are generally known as B2B marketplaces, local search and export portals. Many businesses use one of them and their own storefront together. See the individual comparison pages for who each may suit." },
  { q: "Will Sky Brand put me at the top of Google or of the marketplace?", a: "No one can promise that. Sky Brand gives your store clean, crawlable pages and structured data, and marketplace placement follows a published policy (sponsored listings are labelled), but results depend on your products, content and competition, and on the search engines' own decisions." },
  { q: "What does it cost?", a: "Business Engine plans are listed with prices, free months and what each unlocks on the pricing page. Prices are per month before GST." },
  { q: "Who is Sky Brand not right for?", a: "Businesses that only need a simple listing, that already run a complete stack of their own, or that cannot yet give a store and back office regular attention." },
];

export default async function WhyPage() {
  const [comps, plans] = await Promise.all([listCompetitors(), listEnginePlans()]);
  const from = lowestPlanPrice(plans);
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Why Sky Brand", path: "/why-sky-brand" }]),
        { "@context": "https://schema.org", "@type": "WebPage", name: "Why Sky Brand", url: absUrl("/why-sky-brand"), inLanguage: "en-IN", isPartOf: { "@id": `${absUrl("/")}#website` } },
        faqLd(FAQ),
      ].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow="Why Sky Brand" title="Be found — and build" accent="the business behind it." intro="A directory listing helps buyers find you. Sky Brand adds the store you own and the tools to run what happens next: orders, invoices, documents, funding and learning." crumbs={[{ name: "Home", href: "/" }, { name: "Why Sky Brand" }]} />
      <div className="wrap py-10 sm:py-14">
        <section aria-labelledby="reasons">
          <h2 id="reasons" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Six reasons founders choose Sky Brand</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {WHY_REASONS.map((r, i) => (
              <article key={r.title} className="flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card">
                <p className="font-mono text-[11px] font-semibold text-brand">0{i + 1}</p>
                <h3 className="mt-1 font-display text-lg font-bold leading-snug">{r.title}</h3>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-muted">{r.body}</p>
                <Link href={r.href} className="mt-3 text-sm font-semibold text-brand hover:underline">{r.cta} →</Link>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-14" aria-labelledby="what">
          <h2 id="what" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">What you get on one account</h2>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SKY_CAPABILITIES.map((f) => <li key={f.label} className="flex gap-2 rounded-xl border border-line bg-white p-3 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden /><span><Link href={f.href} className="font-semibold hover:text-brand">{f.label}</Link>{f.plan && <span className="ml-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand">{f.plan}</span>}<span className="block text-muted">{f.text}</span></span></li>)}
          </ul>
          {from && <p className="mt-4 text-[15px] text-ink/85">Business Engine plans start at <b>{formatINR(from)}</b> a month plus GST. <Link href="/pricing" className="font-semibold text-brand hover:underline">See every plan and what it unlocks →</Link></p>}
        </section>

        <section className="mt-14" aria-labelledby="vs">
          <h2 id="vs" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">How Sky Brand differs from directories and portals</h2>
          <div className="relative mt-5 overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <caption className="sr-only">What kind of platform each one is</caption>
              <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr><th scope="col" className="px-4 py-2.5">Platform</th><th scope="col" className="px-4 py-2.5">Generally known as</th><th scope="col" className="px-4 py-2.5">Read the comparison</th></tr></thead>
              <tbody className="[&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_tr]:border-t [&_tr]:border-line">
                <tr><th scope="row" className="font-semibold">Sky Brand</th><td>Marketplace plus a business-building platform</td><td>—</td></tr>
                {comps.map((c) => <tr key={c.slug}><th scope="row" className="font-semibold">{c.name}</th><td>{extraFor(c.slug).descriptor}</td><td><Link href={`/compare/${c.slug}`} className="font-semibold text-brand hover:underline">Sky Brand vs {c.name}</Link></td></tr>)}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-14 rounded-3xl bg-mist p-6 sm:p-8" aria-labelledby="notfit">
          <h2 id="notfit" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">When another platform may fit you better</h2>
          <p className="mt-2 max-w-2xl text-[15px] text-muted">We would rather you choose well than choose us. Consider something else if:</p>
          <ul className="mt-5 grid gap-3 md:grid-cols-2">
            {WHY_NOT.map((w) => <li key={w.title} className="flex gap-3 rounded-2xl bg-white p-4"><X className="mt-0.5 size-4 shrink-0 text-sale" aria-hidden /><span><b className="block text-[15px]">{w.title}</b><span className="text-[14px] leading-relaxed text-muted">{w.body}</span></span></li>)}
          </ul>
        </section>

        <FaqList heading="Questions people ask" items={FAQ.map((f) => ({ q: f.q, a: <p>{f.a}</p> }))} />

        <section className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-night p-6 text-white sm:p-8">
          <div><p className="font-display text-2xl font-bold">Ready to look around?</p><p className="mt-1 text-white/70">Browse the plans, read the insights, or start and see your storefront.</p></div>
          <div className="flex flex-wrap gap-3"><ButtonLink href="/start" arrow>Start your business</ButtonLink><Link href="/pricing" className="inline-flex h-12 items-center rounded-full border border-white/25 px-6 text-[15px] font-semibold hover:border-white">See pricing</Link></div>
        </section>
        <p className="mt-8 max-w-3xl text-[12px] leading-relaxed text-muted"><strong className="font-semibold text-ink/80">{COMPARE_NOTE}</strong> {COMPARE_DISCLAIMER.replace("Last reviewed <date>. ", "")}</p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s (and on edits via publicCache).
export const revalidate = 3600;
