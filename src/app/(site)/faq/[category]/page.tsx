import { notFound } from "next/navigation";
import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { listFaqs } from "@/features/seo/queries";
import { FaqList, PageHero } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd, faqLd } from "@/features/seo/jsonld";
import { Md, mdPlain } from "@/features/seo/markdown";
import { slugify } from "@/lib/format";

type P = { params: Promise<{ category: string }> };
async function load(slug: string) {
  const all = await listFaqs();
  const items = all.filter((f) => slugify(f.category) === slug);
  return { items, name: items[0]?.category ?? "" };
}

export async function generateMetadata({ params }: P) {
  const slug = (await params).category;
  const { items, name } = await load(slug);
  if (!items.length) return { title: "Not found", robots: { index: false } };
  return buildMetadata({ title: `${name} — FAQ`, description: `${items.length} answers: ${items.slice(0, 3).map((f) => f.question).join(" ")}`, path: `/faq/${slug}`, kicker: "FAQ" });
}

export default async function FaqCategory({ params }: P) {
  const slug = (await params).category;
  const { items, name } = await load(slug);
  if (!items.length) notFound();
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }, { name: name, path: `/faq/${slug}` }]), faqLd(items.map((f) => ({ q: f.question, a: mdPlain(f.answer) })))].filter(Boolean) as Record<string, unknown>[]} />
      <PageHero eyebrow="FAQ" title={name} crumbs={[{ name: "Home", href: "/" }, { name: "FAQ", href: "/faq" }, { name }]} />
      <div className="wrap max-w-4xl py-8">
        <FaqList items={items.map((f) => ({ q: f.question, a: <Md source={f.answer} /> }))} />
        <p className="mt-8 text-sm"><Link href="/faq" className="font-semibold text-brand">← All FAQ topics</Link></p>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
export function generateStaticParams() {
  return []; // nothing at build time (no database needed); each page is generated on its first visit, then cached
}
