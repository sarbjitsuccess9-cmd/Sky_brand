import Link from "next/link";
import { ArrowRight, BookOpen, Calculator, CheckSquare, IndianRupee, ListChecks, ReceiptText, Store } from "lucide-react";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { PageHero } from "@/features/seo/components/Parts";
import { INSIGHTS_DISCLAIMER, TOPICS, inrShort, listedByCategory, startupCostData } from "@/features/seo/insights";
import { absUrl } from "@/features/seo/site";

export const metadata = buildMetadata({
  title: "Business insights for Indian sellers and founders",
  description: "Startup cost bands for 300+ business types, GST basics, margin and pricing guides, checklists and a 40-term glossary — practical, India-specific, and free to read.",
  path: "/insights",
  kicker: "Insights",
});

const ICON: Record<string, typeof Calculator> = { "startup-costs": IndianRupee, "gst-basics": ReceiptText, margins: Calculator, checklists: CheckSquare, glossary: BookOpen, "whats-listed": Store };

export default async function InsightsHub() {
  const [cost, listed] = await Promise.all([startupCostData(), listedByCategory()]);
  const topics = TOPICS.filter((t) => t.slug !== "whats-listed" || listed.rows.length > 0);
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Insights", path: "/insights" }]),
        itemListLd("Sky Brand business insights", topics.map((t) => ({ name: t.title, path: `/insights/${t.slug}` }))),
        { "@context": "https://schema.org", "@type": "CollectionPage", name: "Business insights", url: absUrl("/insights"), inLanguage: "en-IN", isPartOf: { "@id": `${absUrl("/")}#website` } },
      ]} />
      <PageHero eyebrow="Insights" title="Numbers and checklists for" accent="Indian sellers." intro="Evergreen guidance you can use today: what a business costs to start, how GST and margins work, checklists to tick off and the words traders use. Costs come from our own directory; the rest is plain-language general guidance." crumbs={[{ name: "Home", href: "/" }, { name: "Insights" }]} />
      <div className="wrap py-10 sm:py-14">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((t) => {
            const I = ICON[t.slug] ?? ListChecks;
            return (
              <Link key={t.slug} href={`/insights/${t.slug}`} className="group flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
                <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand"><I className="size-5" aria-hidden /></span>
                <p className="eyebrow mt-4 text-brand">{t.kicker}</p>
                <h2 className="mt-1 font-display text-xl font-bold leading-snug">{t.title}</h2>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-muted">{t.short}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand">Read <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden /></span>
              </Link>
            );
          })}
        </div>

        {cost.total > 0 && (
          <section className="mt-14" aria-labelledby="bands">
            <h2 id="bands" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">How many business types fit your budget</h2>
            <p className="mt-2 max-w-2xl text-[15px] text-muted">Of the {cost.total} business types in the Sky Brand directory, the number whose lowest startup estimate falls in each band.</p>
            <ul className="mt-5 space-y-2">
              {cost.bands.map((b) => (
                <li key={b.id} className="grid grid-cols-[130px_1fr_40px] items-center gap-3 text-[14px] sm:grid-cols-[170px_1fr_48px]">
                  <span className="font-medium">{b.label}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-mist"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(2, Math.round((b.n / cost.total) * 100))}%` }} /></span>
                  <span className="text-right font-mono text-[13px] tabular-nums">{b.n}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[14px]"><Link href="/insights/startup-costs" className="font-semibold text-brand hover:underline">See the full cost table by sector →</Link> · Lowest-cost idea: {cost.cheapest[0] ? <Link href={`/business/${cost.cheapest[0].slug}`} className="font-semibold text-brand hover:underline">{cost.cheapest[0].name} from {inrShort(cost.cheapest[0].min)}</Link> : null}</p>
          </section>
        )}

        <section className="mt-14 grid gap-4 md:grid-cols-3" aria-label="More to read">
          {[
            { href: "/blog", t: "Guides and articles", d: "Long-form, India-specific answers on selling, GST, sourcing and exporting." },
            { href: "/faq", t: "Questions and answers", d: "Short answers about Sky Brand, plans, payments and GST basics." },
            { href: "/business", t: "300+ business ideas", d: "Each with investment, licences, steps and how long it takes to launch." },
          ].map((c) => <Link key={c.href} href={c.href} className="rounded-2xl bg-mist p-5 transition hover:bg-brand-50"><p className="font-display text-lg font-bold">{c.t}</p><p className="mt-1 text-[14px] text-muted">{c.d}</p></Link>)}
        </section>
        <p className="mt-10 max-w-3xl text-[12px] leading-relaxed text-muted">{INSIGHTS_DISCLAIMER}</p>
      </div>
    </>
  );
}

export const revalidate = 3600;
