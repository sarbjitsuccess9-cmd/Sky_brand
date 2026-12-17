import Link from "next/link";
import { notFound } from "next/navigation";
import { buildMetadata } from "@/features/seo/metadata";
import { fillTokens, getPage, listPages } from "@/features/seo/queries";
import { pageTokens } from "@/features/seo/pageTokens";
import { Md } from "@/features/seo/markdown";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { Crumbs } from "@/features/seo/components/Parts";
import { formatDate } from "@/lib/format";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P) {
  const p = await getPage(`legal-${(await params).slug}`);
  if (!p) return { title: "Page not found", robots: { index: false } };
  return buildMetadata({ title: p.title, description: p.description ?? p.title, path: `/legal/${(await params).slug}`, kicker: "Legal" });
}

export default async function LegalPage({ params }: P) {
  const slug = (await params).slug;
  const [page, all] = await Promise.all([getPage(`legal-${slug}`), listPages("legal")]);
  if (!page) notFound();
  const tk = await pageTokens(page.effective_date);
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Terms & policies", path: "/legal" }, { name: page.title, path: `/legal/${slug}` }]), { "@context": "https://schema.org", "@type": "WebPage", name: page.title, dateModified: page.updated_at.replace(" ", "T"), url: `${tk.site}/legal/${slug}` }]} />
      <div className="wrap grid gap-10 py-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav aria-label="Policies" className="rounded-2xl border border-line bg-white p-4">
            <p className="eyebrow mb-2 text-muted">Policies</p>
            <ul className="space-y-1.5 text-[13.5px]">
              {all.map((p) => <li key={p.slug}><Link href={`/legal/${p.slug.replace(/^legal-/, "")}`} className={p.slug === page.slug ? "font-semibold text-brand" : "text-ink/75 hover:text-brand"}>{p.title}</Link></li>)}
            </ul>
          </nav>
          <nav aria-label="On this page" className="mt-4 hidden rounded-2xl border border-line bg-white p-4 lg:block">
            <p className="eyebrow mb-2 text-muted">On this page</p>
            <ol className="space-y-1.5 text-[13px]">{page.sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="text-ink/70 hover:text-brand">{s.heading}</a></li>)}</ol>
          </nav>
        </aside>
        <article className="max-w-3xl">
          <Crumbs items={[{ name: "Home", href: "/" }, { name: "Terms & policies", href: "/legal" }, { name: page.title }]} />
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink">{page.title}</h1>
          <p className="mt-2 text-[13px] text-muted">Version {page.version}{page.effective_date && <> · effective {formatDate(page.effective_date)}</>} · last updated {formatDate(page.updated_at)}</p>
          {page.description && <p className="mt-4 text-lg leading-relaxed text-muted">{page.description}</p>}
          {page.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="mt-9 font-display text-xl font-bold text-ink">{i + 1}. {s.heading}</h2>
              <Md source={fillTokens(s.body, tk)} />
            </section>
          ))}
          <p className="mt-10 border-t border-line pt-4 text-[13px] text-muted">Questions about this page? Write to <a className="text-brand" href={`mailto:${tk.support_email}`}>{tk.support_email}</a> or use the <Link href="/support" className="text-brand">help centre</Link>.</p>
        </article>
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
