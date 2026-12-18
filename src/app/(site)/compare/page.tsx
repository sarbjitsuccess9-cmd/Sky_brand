import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { listCompetitors, listFaqs } from "@/features/seo/queries";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd, faqLd, itemListLd } from "@/features/seo/jsonld";
import { Md, mdPlain } from "@/features/seo/markdown";
import { COMPARE_DISCLAIMER } from "@/features/seo/components/CompareParts";
import { COMPARE_NOTE, extraFor } from "@/features/seo/compareContent";

export const metadata = buildMetadata({ title: "Sky Brand vs IndiaMART, JustDial, TradeIndia, ExportersIndia", description: "A fair look at how Sky Brand differs from B2B directories and local listing services: your own storefront, the Business Engine, learning and when another platform may suit you better.", path: "/compare", kicker: "Compare" });

export default async function CompareHub() {
  const [comps, faqs] = await Promise.all([listCompetitors(), listFaqs("Why Sky Brand")]);
  return (
    <>
      <JsonLd data={[
        breadcrumbLd([{ name: "Home", path: "/" }, { name: "Compare", path: "/compare" }]),
        itemListLd("Sky Brand comparisons", comps.map((c) => ({ name: `Sky Brand vs ${c.name}`, path: `/compare/${c.slug}` }))),
        faqLd(faqs.map((f) => ({ q: f.question, a: mdPlain(f.answer) }))),
      ].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow="Compare" title="Directories list you." accent="Sky Brand builds you." intro="Marketplaces and directories are good at one thing: getting your listing in front of buyers. Sky Brand starts from a different question — what does it take to build and run the business itself?" crumbs={[{ name: "Home", href: "/" }, { name: "Compare" }]} />
      <div className="wrap py-10">
        <h2 className="font-display text-2xl font-bold tracking-tight">Choose a comparison</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {comps.map((c) => (
            <Link key={c.slug} href={`/compare/${c.slug}`} className="rounded-2xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <p className="eyebrow text-brand">{extraFor(c.slug).descriptor}</p>
              <h3 className="mt-1 font-display text-xl font-bold">Sky Brand vs {c.name}</h3>
              <p className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-muted">{extraFor(c.slug).about}</p>
              <p className="mt-3 text-sm font-semibold text-brand">See the comparison →</p>
            </Link>
          ))}
          <Link href="/why-sky-brand" className="rounded-2xl border border-brand/30 bg-brand-50 p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
            <p className="eyebrow text-brand">The short version</p>
            <h3 className="mt-1 font-display text-xl font-bold">Why Sky Brand</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">What you get, what it costs, and the cases where another platform is the better choice.</p>
            <p className="mt-3 text-sm font-semibold text-brand">Read why →</p>
          </Link>
        </div>

        <h2 className="mt-12 font-display text-2xl font-bold tracking-tight">Kinds of platform, side by side</h2>
        <div className="relative mt-4 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[680px] text-left text-[14px]">
            <caption className="sr-only">Sky Brand and other platforms by kind of service</caption>
            <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr><th scope="col" className="px-4 py-2.5">Platform</th><th scope="col" className="px-4 py-2.5">Generally known as</th><th scope="col" className="px-4 py-2.5">May suit</th></tr></thead>
            <tbody className="[&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:py-3 [&_th]:align-top [&_tr]:border-t [&_tr]:border-line">
              <tr><th scope="row" className="font-semibold">Sky Brand</th><td>Marketplace plus a business-building platform: storefront, Business Engine, academy and experts.</td><td>Founders and sellers who want a brand they own and tools to run it.</td></tr>
              {comps.map((c) => <tr key={c.slug}><th scope="row" className="font-semibold"><Link href={`/compare/${c.slug}`} className="hover:text-brand">{c.name}</Link></th><td>{extraFor(c.slug).descriptor}</td><td>{extraFor(c.slug).suits}</td></tr>)}
            </tbody>
          </table>
        </div>

        <FaqList heading="Why choose Sky Brand over marketplaces and directories?" items={faqs.map((f) => ({ q: f.question, a: <Md source={f.answer} /> }))} />
        <p className="mt-10 max-w-3xl rounded-xl bg-mist p-4 text-[12px] leading-relaxed text-muted"><strong className="font-semibold text-ink/80">{COMPARE_NOTE}</strong> {COMPARE_DISCLAIMER.replace("Last reviewed <date>. ", "")}</p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
