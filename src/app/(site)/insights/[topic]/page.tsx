import Link from "next/link";
import { notFound } from "next/navigation";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, faqLd, itemListLd } from "@/features/seo/jsonld";
import { Crumbs, FaqList, PageHero } from "@/features/seo/components/Parts";
import { CHECKLISTS, GLOSSARY, GST_SECTIONS, INSIGHTS_DISCLAIMER, MARGIN_SECTIONS, MIN_PRODUCTS_PER_CATEGORY, MIN_SELLERS_PER_CATEGORY, TOPICS, faqFor, inrShort, listedByCategory, startupCostData, topicBySlug, type Section } from "@/features/seo/insights";
import { absUrl } from "@/features/seo/site";

type P = { params: Promise<{ topic: string }> };

export async function generateMetadata({ params }: P) {
  const t = topicBySlug((await params).topic);
  if (!t) return { title: "Not found", robots: { index: false } };
  const thin = t.slug === "whats-listed" && (await listedByCategory()).rows.length === 0;
  return buildMetadata({ title: t.title, description: t.description, path: `/insights/${t.slug}`, kicker: t.kicker, noindex: thin });
}

function Sections({ items }: { items: Section[] }) {
  return (
    <div className="space-y-8">
      {items.map((s) => (
        <section key={s.id} id={s.id} className="scroll-mt-28">
          <h2 className="font-display text-2xl font-bold tracking-tight">{s.heading}</h2>
          {s.body.map((p) => <p key={p.slice(0, 40)} className="mt-3 text-[16px] leading-relaxed text-ink/85">{p}</p>)}
          {s.list && <ul className="mt-3 list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed text-ink/85 marker:text-brand">{s.list.map((l) => <li key={l}>{l}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

export default async function InsightTopic({ params }: P) {
  const slug = (await params).topic;
  const t = topicBySlug(slug);
  if (!t) notFound();
  const faqs = faqFor(slug);
  const ld: Record<string, unknown>[] = [
    breadcrumbLd([{ name: "Home", path: "/" }, { name: "Insights", path: "/insights" }, { name: t.title, path: `/insights/${t.slug}` }]),
    { "@context": "https://schema.org", "@type": "WebPage", name: t.title, description: t.description, url: absUrl(`/insights/${t.slug}`), inLanguage: "en-IN", isPartOf: { "@id": `${absUrl("/")}#website` } },
  ];
  const f = faqLd(faqs);
  if (f) ld.push(f);
  let body: React.ReactNode = null;

  if (slug === "startup-costs") {
    const c = await startupCostData();
    ld.push(itemListLd("Lowest-cost business ideas", c.cheapest.map((x) => ({ name: x.name, path: `/business/${x.slug}` }))));
    body = (
      <>
        <p className="text-[16px] leading-relaxed text-ink/85">These figures come from the {c.total} business types in the Sky Brand directory. Each type has a lowest and highest startup estimate; below we show the middle of those estimates per sector and the cheapest ideas to begin with. They are planning ranges, not quotes — your city, scale and choices change the real cost.</p>
        <h2 className="mt-8 font-display text-2xl font-bold">By sector</h2>
        <div className="relative mt-4 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[560px] text-left text-[14px]">
            <caption className="sr-only">Typical startup investment by sector, from the Sky Brand business directory</caption>
            <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr><th scope="col" className="px-4 py-2.5">Sector</th><th scope="col" className="px-4 py-2.5">Types</th><th scope="col" className="px-4 py-2.5">Lowest start</th><th scope="col" className="px-4 py-2.5">Typical range (median)</th></tr></thead>
            <tbody className="[&_td]:px-4 [&_td]:py-2.5 [&_th]:px-4 [&_th]:py-2.5 [&_tr]:border-t [&_tr]:border-line">
              {c.sectors.map((s) => <tr key={s.slug}><th scope="row" className="font-medium"><Link href={`/business/sector/${s.slug}`} className="hover:text-brand">{s.name}</Link></th><td className="tabular-nums">{s.n}</td><td className="tabular-nums">{inrShort(s.from)}</td><td className="tabular-nums">{inrShort(s.typicalMin)} – {inrShort(s.typicalMax)}</td></tr>)}
            </tbody>
          </table>
        </div>
        <h2 className="mt-10 font-display text-2xl font-bold">By budget</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {c.bands.filter((b) => b.n > 0).map((b) => (
            <div key={b.id} className="rounded-2xl border border-line bg-white p-4">
              <p className="font-display text-lg font-bold">{b.label} <span className="font-mono text-[12px] font-normal text-muted">· {b.n} types</span></p>
              <ul className="mt-2 space-y-1 text-[14px]">{b.examples.map((e) => <li key={e.slug}><Link href={`/business/${e.slug}`} className="text-brand hover:underline">{e.name}</Link> <span className="text-muted">— {inrShort(e.min)} to {inrShort(e.max)}</span></li>)}</ul>
            </div>
          ))}
        </div>
        <h2 className="mt-10 font-display text-2xl font-bold">Fifteen lowest-cost ideas to begin with</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-[15px] marker:text-brand">
          {c.cheapest.map((x) => <li key={x.slug}><Link href={`/business/${x.slug}`} className="font-semibold text-brand hover:underline">{x.name}</Link> <span className="text-muted">({x.sector}) — from {inrShort(x.min)}{x.time ? `, about ${x.time} to launch` : ""}</span></li>)}
        </ol>
      </>
    );
  } else if (slug === "gst-basics") body = <Sections items={GST_SECTIONS} />;
  else if (slug === "margins") body = <Sections items={MARGIN_SECTIONS} />;
  else if (slug === "checklists") {
    ld.push(itemListLd("Business checklists", CHECKLISTS.map((c) => ({ name: c.title, path: `/insights/checklists#${c.id}` }))));
    body = (
      <div className="space-y-10">
        {CHECKLISTS.map((c) => (
          <section key={c.id} id={c.id} className="scroll-mt-28">
            <h2 className="font-display text-2xl font-bold tracking-tight">{c.title}</h2>
            <p className="mt-2 text-[15px] text-muted">{c.intro}</p>
            <ul className="mt-4 space-y-2">{c.items.map((i) => <li key={i} className="flex gap-3 rounded-xl border border-line bg-white p-3 text-[15px]"><span className="mt-1 size-4 shrink-0 rounded border-2 border-brand" aria-hidden /><span>{i}</span></li>)}</ul>
          </section>
        ))}
      </div>
    );
  } else if (slug === "glossary") {
    const sorted = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
    ld.push({ "@context": "https://schema.org", "@type": "DefinedTermSet", name: "Business and trade glossary for Indian sellers", url: absUrl("/insights/glossary"), hasDefinedTerm: sorted.map((g) => ({ "@type": "DefinedTerm", name: g.term, description: g.def, inDefinedTermSet: absUrl("/insights/glossary") })) });
    body = (
      <dl className="grid gap-3 md:grid-cols-2">
        {sorted.map((g) => <div key={g.term} className="rounded-xl border border-line bg-white p-4"><dt className="font-display text-[16px] font-bold">{g.term}</dt><dd className="mt-1 text-[14.5px] leading-relaxed text-ink/80">{g.def}</dd></div>)}
      </dl>
    );
  } else if (slug === "whats-listed") {
    const l = await listedByCategory();
    if (!l.rows.length) {
      body = <p className="text-[16px] leading-relaxed text-ink/85">We publish this page when there are enough live products and sellers in a category for the counts to mean something (at least {MIN_PRODUCTS_PER_CATEGORY} products from {MIN_SELLERS_PER_CATEGORY} sellers). That is not the case yet, so there is nothing to show.</p>;
    } else {
      ld.push(itemListLd("Categories on Sky Brand", l.rows.map((r) => ({ name: r.name, path: `/shop/category/${r.slug}` }))));
      body = (
        <>
          <p className="text-[16px] leading-relaxed text-ink/85">Live product listings and sellers per category on the Sky Brand marketplace today. Only categories with at least {MIN_PRODUCTS_PER_CATEGORY} products from {MIN_SELLERS_PER_CATEGORY} sellers are shown. These are listing counts, not sales figures.</p>
          <div className="relative mt-5 overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[420px] text-left text-[14px]">
              <caption className="sr-only">Live products and sellers by category</caption>
              <thead className="bg-mist text-[12px] uppercase tracking-wide text-muted"><tr><th scope="col" className="px-4 py-2.5">Category</th><th scope="col" className="px-4 py-2.5">Live products</th><th scope="col" className="px-4 py-2.5">Sellers</th></tr></thead>
              <tbody className="[&_td]:px-4 [&_td]:py-2.5 [&_th]:px-4 [&_th]:py-2.5 [&_tr]:border-t [&_tr]:border-line">{l.rows.map((r) => <tr key={r.id}><th scope="row" className="font-medium"><Link href={`/shop/category/${r.slug}`} className="hover:text-brand">{r.name}</Link></th><td className="tabular-nums">{r.products}</td><td className="tabular-nums">{r.sellers}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      );
    }
  }
  return (
    <>
      <JsonLd data={ld} />
      <PageHero eyebrow={`Insights · ${t.kicker}`} title={t.title} intro={t.short} crumbs={[{ name: "Home", href: "/" }, { name: "Insights", href: "/insights" }, { name: t.kicker }]} />
      <div className="wrap max-w-4xl py-10 sm:py-14">
        {body}
        <FaqList heading="Quick answers" items={faqs.map((x) => ({ q: x.q, a: <p>{x.a}</p> }))} />
        <p className="mt-10 rounded-xl bg-mist p-4 text-[12.5px] leading-relaxed text-muted"><strong className="font-semibold text-ink/80">Please note.</strong> {INSIGHTS_DISCLAIMER}</p>
        <div className="mt-8 flex flex-wrap gap-2 text-sm">
          {TOPICS.filter((x) => x.slug !== slug && x.slug !== "whats-listed").map((x) => <Link key={x.slug} href={`/insights/${x.slug}`} className="rounded-full border border-line px-3.5 py-1.5 font-medium hover:border-brand hover:text-brand">{x.kicker}</Link>)}
        </div>
        <div className="mt-8"><Crumbs items={[{ name: "Home", href: "/" }, { name: "Insights", href: "/insights" }, { name: t.kicker }]} /></div>
      </div>
    </>
  );
}

export const revalidate = 3600;
export function generateStaticParams() {
  return []; // built on first visit, then cached (no database needed at build time)
}
