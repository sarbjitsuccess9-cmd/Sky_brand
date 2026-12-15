import type { Metadata } from "next";
import { keywordsForPath } from "@/features/keywords/seo";
import { AdSlot } from "@/features/ads/components/AdSlot";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { exec } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import { Img } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { buildMetadata } from "@/features/seo/metadata";
import { getPostBySlug, relatedPosts } from "@/features/seo/queries";
import { JsonLd, articleLd, breadcrumbLd, faqLd, videoLd } from "@/features/seo/jsonld";
import { Md, mdHeadings, wordCount } from "@/features/seo/markdown";
import { Crumbs, FaqList, KeyTakeaways, PostCard, ShareRow, Toc, TYPE_LABEL, VideoWithTranscript } from "@/features/seo/components/Parts";
import { resolveImage } from "@/lib/media";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getPostBySlug((await params).slug);
  if (!p) return { title: "Article not found", robots: { index: false } };
  const img = p.hero_image || p.poster;
  return buildMetadata({
    title: p.title, description: p.summary || p.title, path: p.canonical_url?.startsWith("/") ? p.canonical_url : `/blog/${p.slug}`,
    image: img ? resolveImage(img) : undefined, type: p.type === "vlog" ? "video.other" : "article", keywords: [p.primary_keyword ?? "", ...p.tags, ...(await keywordsForPath(`/blog/${p.slug}`))].filter(Boolean),
    publishedTime: p.published_at ?? undefined, modifiedTime: p.updated_at ?? p.published_at ?? undefined, kicker: p.category,
  });
}

export default async function PostPage({ params }: P) {
  const { slug } = await params;
  const session = await getSession();
  const p = await getPostBySlug(slug, session?.role === "admin"); // staff can preview drafts
  if (!p) notFound();
  const live = p.status !== "draft" && !!p.published_at && new Date(p.published_at.replace(" ", "T")).getTime() <= Date.now();
  if (live) after(() => exec("UPDATE sky_posts SET views = views + 1 WHERE id = ?", [p.id]).catch(() => undefined));
  const related = await relatedPosts(p, 3);
  const path = `/blog/${p.slug}`;
  const heads = mdHeadings(p.body);
  const iso = (d: string | null) => (d ? d.replace(" ", "T") : undefined);
  const ld = [
    breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: p.title, path }]),
    articleLd({ headline: p.title, description: p.summary || p.title, path, image: p.hero_image || p.poster || undefined, published: iso(p.published_at), modified: iso(p.updated_at), author: p.author_name, keywords: p.tags.join(", "), section: p.category, wordCount: wordCount(p.body) }),
    p.video_url ? videoLd({ name: p.title, description: p.summary || p.title, path, contentUrl: p.video_url, thumbnail: p.poster || p.hero_image || "/media/brand/og-image.jpg", uploaded: iso(p.published_at) ?? new Date().toISOString(), durationSec: p.duration_sec, transcript: p.transcript }) : null,
    faqLd(p.faq),
  ].filter(Boolean) as Record<string, unknown>[];
  return (
    <>
      <JsonLd data={ld} />
      {!live && <div className="bg-warn px-4 py-1.5 text-center text-[12px] font-semibold text-white">Preview — this {p.status} post is not public yet.</div>}
      <article className="wrap py-8 sm:py-10">
        <Crumbs items={[{ name: "Home", href: "/" }, { name: "Blog", href: "/blog" }, { name: p.category, href: `/blog?category=${encodeURIComponent(p.category)}` }, { name: p.title }]} />
        <AdSlot slot="blog_inline" terms={p.title} className="mt-4 max-w-4xl" />
        <header className="mt-4 max-w-4xl">
          <p className="eyebrow text-brand">{TYPE_LABEL[p.type]} · {p.category}</p>
          <h1 className="mt-2 font-display text-[30px] font-bold leading-[1.08] tracking-[-0.03em] text-ink sm:text-5xl">{p.title}</h1>
          {p.summary && <p className="mt-3 text-lg leading-relaxed text-muted">{p.summary}</p>}
          <p className="mt-4 text-[13px] text-muted">
            By <span className="font-medium text-ink">{p.author_name}</span> · {p.reading_minutes} min read · Published {formatDate(p.published_at)}
            {p.updated_at && p.published_at && p.updated_at.slice(0, 10) !== p.published_at.slice(0, 10) && <> · <span className="font-medium text-ink">Last updated {formatDate(p.updated_at)}</span></>}
          </p>
        </header>
        <VideoWithTranscript p={p} />
        {!p.video_url && p.hero_image && <Img src={p.hero_image} alt="" className="mt-6 aspect-[16/7] w-full max-w-5xl rounded-2xl" loading="eager" />}
        <div className="mt-2 grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="max-w-3xl">
            <KeyTakeaways items={p.takeaways} />
            <Md source={p.body} />
            <FaqList heading="Questions this answers" items={p.faq.map((f) => ({ q: f.q, a: f.a }))} />
            <div className="mt-8 rounded-2xl bg-night p-6 text-white">
              <p className="font-display text-xl font-bold">Ready to turn this into action?</p>
              <p className="mt-1 text-sm text-white/70">Start your business on Sky Brand — brand, storefront and first listings in minutes.</p>
              <div className="mt-4 flex flex-wrap gap-2"><ButtonLink href="/start" arrow>Start your business</ButtonLink><ButtonLink href="/experts" variant="glass">Talk to an expert</ButtonLink></div>
            </div>
            <div className="mt-6 border-t border-line pt-4"><ShareRow path={path} title={p.title} /></div>
            <p className="mt-4 text-[12px] text-faint">General information, not legal, tax or financial advice. Rules and fees change — confirm on the official site or with a professional.</p>
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <Toc items={heads} />
            {p.tags.length > 0 && <div className="flex flex-wrap gap-1.5">{p.tags.slice(0, 8).map((t) => <span key={t} className="rounded-full bg-mist px-2.5 py-1 text-[11px] text-muted">#{t}</span>)}</div>}
          </aside>
        </div>
        {related.length > 0 && (
          <section className="mt-12 border-t border-line pt-8">
            <h2 className="font-display text-2xl font-bold">Keep reading</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <PostCard key={r.id} p={r} />)}</div>
            <p className="mt-5 text-sm"><Link href="/blog" className="font-semibold text-brand">All articles →</Link></p>
          </section>
        )}
      </article>
    </>
  );
}
