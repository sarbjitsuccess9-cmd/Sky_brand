import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { keywordsForPath } from "@/features/keywords/seo";
import { buildMetadata } from "@/features/seo/metadata";
import { getPostBySlug } from "@/features/seo/queries";
import { PostArticle } from "@/features/seo/components/PostArticle";
import { resolveImage } from "@/lib/media";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getPostBySlug((await params).slug);
  if (!p) return { title: "Article not found", robots: { index: false } };
  const img = p.hero_image || p.poster;
  return buildMetadata({
    title: p.title, description: (p.summary && p.summary.length >= 120 ? p.summary : [p.summary, p.takeaways[0]].filter(Boolean).join(" ")) || p.title, path: p.canonical_url?.startsWith("/") ? p.canonical_url : `/blog/${p.slug}`,
    image: img ? resolveImage(img) : undefined, type: p.type === "vlog" ? "video.other" : "article", keywords: [p.primary_keyword ?? "", ...p.tags, ...(await keywordsForPath(`/blog/${p.slug}`))].filter(Boolean),
    publishedTime: p.published_at ?? undefined, modifiedTime: p.updated_at ?? p.published_at ?? undefined, kicker: p.category,
  });
}

export default async function PostPage({ params }: P) {
  const { slug } = await params;
  const p = await getPostBySlug(slug); // live posts only: this page is cached and shared. Staff preview drafts at /blog/preview/<slug>.
  if (!p) notFound();
  return <PostArticle p={p} live />;
}

// Public page: built once and shared (ISR). Edits call revalidatePath("/blog/<slug>") in the SEO actions; the view counter is a beacon (ContentView).
export const revalidate = 600;
export function generateStaticParams() {
  return []; // nothing at build time; generated on first visit, then cached
}
