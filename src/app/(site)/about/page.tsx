import Link from "next/link";
import { notFound } from "next/navigation";
import { buildMetadata } from "@/features/seo/metadata";
import { fillTokens, getPage } from "@/features/seo/queries";
import { pageTokens } from "@/features/seo/pageTokens";
import { Md } from "@/features/seo/markdown";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { PageHero } from "@/features/seo/components/Parts";
import { ButtonLink } from "@/components/ui/Button";

export async function generateMetadata() {
  const p = await getPage("about");
  return buildMetadata({ title: p?.title ?? "About Sky Brand", description: p?.description ?? "Who we are, what we believe and how we work.", path: "/about", kicker: "About" });
}

export default async function About() {
  const page = await getPage("about");
  if (!page) notFound();
  const tk = await pageTokens(page.effective_date);
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }]), { "@context": "https://schema.org", "@type": "AboutPage", name: page.title, url: `${tk.site}/about`, about: { "@id": `${tk.site}/#organization` } }]} />
      <PageHero eyebrow="About" title="Built so more people can" accent="start something of their own." intro={page.description ?? undefined} crumbs={[{ name: "Home", href: "/" }, { name: "About" }]} />
      <div className="wrap grid gap-10 py-10 lg:grid-cols-[1fr_300px]">
        <div className="max-w-3xl">
          {page.sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="mt-8 font-display text-2xl font-bold tracking-tight text-ink first:mt-0">{s.heading}</h2>
              <Md source={fillTokens(s.body, tk)} />
            </section>
          ))}
        </div>
        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-white p-5">
            <p className="font-display text-lg font-bold">Explore</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[["/what-we-provide", "What we provide"], ["/compare", "Sky Brand vs other platforms"], ["/faq", "FAQ"], ["/legal", "Terms & policies"], ["/blog", "Blog & guides"], ["/support", "Help centre"]].map(([h, l]) => <li key={h}><Link href={h!} className="text-brand hover:underline">{l}</Link></li>)}
            </ul>
          </div>
          <ButtonLink href="/start" arrow className="w-full justify-center">Start your business</ButtonLink>
        </aside>
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 3600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 3600;
