import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { listCompetitors, listFaqs } from "@/features/seo/queries";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { Md, mdPlain } from "@/features/seo/markdown";
import { COMPARE_DISCLAIMER } from "@/features/seo/components/CompareParts";

export const metadata = buildMetadata({ title: "Sky Brand vs business directories and marketplaces", description: "A fair look at how Sky Brand differs from B2B directories and marketplaces: your own storefront and brand, the Business Engine, learning and a network builder in one place.", path: "/compare", kicker: "Compare" });

export default async function CompareHub() {
  const [comps, faqs] = await Promise.all([listCompetitors(), listFaqs("Why Sky Brand")]);
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Compare", path: "/compare" }]), faqLd(faqs.map((f) => ({ q: f.question, a: mdPlain(f.answer) })))].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow="Compare" title="Directories list you." accent="Sky Brand builds you." intro="Marketplaces and directories are good at one thing: getting your listing in front of buyers. Sky Brand starts from a different question — what does it take to build and run the business itself?" crumbs={[{ name: "Home", href: "/" }, { name: "Compare" }]} />
      <div className="wrap py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {comps.map((c) => (
            <Link key={c.slug} href={`/compare/${c.slug}`} className="rounded-2xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <p className="eyebrow text-brand">{c.kind}</p>
              <h2 className="mt-1 font-display text-xl font-bold">Sky Brand vs {c.name}</h2>
              <p className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-muted">{mdPlain(c.intro)}</p>
              <p className="mt-3 text-sm font-semibold text-brand">See the comparison →</p>
            </Link>
          ))}
        </div>
        <FaqList heading="Why choose Sky Brand over marketplaces and directories?" items={faqs.map((f) => ({ q: f.question, a: <Md source={f.answer} /> }))} />
        <p className="mt-10 max-w-3xl text-[12px] leading-relaxed text-muted">{COMPARE_DISCLAIMER}</p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
