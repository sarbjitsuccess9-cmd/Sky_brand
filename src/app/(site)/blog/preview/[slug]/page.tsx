import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPostBySlug } from "@/features/seo/queries";
import { PostArticle } from "@/features/seo/components/PostArticle";

// Staff preview of a post, drafts and scheduled posts included. Not cached (it reads the session) and never indexed.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Post preview", robots: { index: false, follow: false } };

export default async function PostPreview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getSession();
  if (session?.role !== "admin") notFound();
  const p = await getPostBySlug(slug, true);
  if (!p) notFound();
  const live = p.status !== "draft" && !!p.published_at && new Date(p.published_at.replace(" ", "T")).getTime() <= Date.now();
  return (
    <>
      {!live && <div className="bg-warn px-4 py-1.5 text-center text-[12px] font-semibold text-white">Preview — this {p.status} post is not public yet.</div>}
      <PostArticle p={p} live={false} />
    </>
  );
}
