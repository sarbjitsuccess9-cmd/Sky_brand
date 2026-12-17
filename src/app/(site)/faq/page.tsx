import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { listFaqs } from "@/features/seo/queries";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { Md, mdPlain } from "@/features/seo/markdown";
import { slugify } from "@/lib/format";

export const metadata = buildMetadata({ title: "FAQ — Sky Brand, selling, GST basics, payments", description: "Short, honest answers: how Sky Brand works, how it differs from directories and marketplaces, GST and registration basics, selling, shipping, payments and the network programme.", path: "/faq", kicker: "FAQ" });

export default async function FaqPage() {
  const faqs = await listFaqs();
  const cats = [...new Set(faqs.map((f) => f.category))];
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }]), faqLd(faqs.map((f) => ({ q: f.question, a: mdPlain(f.answer) })))].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow="FAQ" title="Questions," accent="answered straight." intro="Rules and fees change; where an answer depends on them we say so and point you to the official source." crumbs={[{ name: "Home", href: "/" }, { name: "FAQ" }]} />
      <div className="wrap grid gap-8 py-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="FAQ topics" className="lg:sticky lg:top-24 lg:self-start"><ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1.5">{cats.map((c) => <li key={c}><Link href={`/faq/${slugify(c)}`} className="rounded-full bg-mist px-3 py-1.5 text-[13px] text-ink/80 hover:text-brand lg:block lg:rounded-lg">{c}</Link></li>)}</ul></nav>
        <div className="max-w-3xl">
          {cats.map((c) => (
            <div key={c} id={slugify(c)} className="scroll-mt-24">
              <FaqList heading={c} items={faqs.filter((f) => f.category === c).map((f) => ({ q: f.question, a: <Md source={f.answer} /> }))} />
            </div>
          ))}
          <p className="mt-10 text-sm text-muted">Still stuck? Visit the <Link href="/support" className="text-brand">help centre</Link> or <Link href="/experts" className="text-brand">talk to an expert</Link>.</p>
        </div>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
