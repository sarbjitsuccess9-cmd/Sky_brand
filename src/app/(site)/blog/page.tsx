import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata, isFilteredListing } from "@/features/seo/metadata";
import { countPosts, listPosts, postCategories, PAGE_SIZE, POST_TYPES, type PostType } from "@/features/seo/queries";
import { PageHero, PostCard, TYPE_LABEL } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";

type SP = { type?: string; category?: string; q?: string; page?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const total = await countPosts();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return buildMetadata({
    title: page > 1 ? `Blog, guides and vlogs — page ${page}` : "Blog, guides and vlogs on starting a business in India",
    description: "Plain answers to the questions people really ask: GST, Udyam, selling online, exports, franchise, funding, MLM basics and more.",
    path: page > 1 ? `/blog?page=${page}` : "/blog",
    noindex: isFilteredListing(sp as Record<string, string>),
    prev: page > 1 ? (page === 2 ? "/blog" : `/blog?page=${page - 1}`) : undefined,
    next: page < pages ? `/blog?page=${page + 1}` : undefined,
    kicker: "Blog",
  });
}

export default async function BlogIndex({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const type = (POST_TYPES as readonly string[]).includes(sp.type ?? "") ? (sp.type as PostType) : undefined;
  const [posts, total, cats] = await Promise.all([listPosts({ type, category: sp.category, q: sp.q?.slice(0, 80), page }), countPosts({ type, category: sp.category }), postCategories()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (o: Partial<SP>) => { const q = new URLSearchParams(); const m = { ...sp, ...o }; for (const [k, v] of Object.entries(m)) if (v) q.set(k, String(v)); const s = q.toString(); return `/blog${s ? `?${s}` : ""}`; };
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }]), itemListLd("Latest articles", posts.map((p) => ({ name: p.title, path: `/blog/${p.slug}` })))]} />
      <PageHero eyebrow="Blog · guides · vlogs" title="Answers to what you're" accent="really asking." intro="Every article starts from a real question — how to register, what to charge, where to sell — and ends with what to do next." crumbs={[{ name: "Home", href: "/" }, { name: "Blog" }]} />
      <div className="wrap py-8">
        <form action="/blog" className="mb-5 flex flex-wrap items-center gap-2">
          <input name="q" defaultValue={sp.q} placeholder="Search questions…" className="h-10 w-full max-w-xs rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-brand sm:w-72" />
          <Link href="/blog" className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${!type && !sp.category ? "bg-ink text-white" : "border border-line"}`}>All</Link>
          {POST_TYPES.filter((t) => t !== "comparison" && t !== "faq").map((t) => <Link key={t} href={href({ type: t, page: undefined })} className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${type === t ? "bg-ink text-white" : "border border-line hover:border-brand"}`}>{TYPE_LABEL[t]}s</Link>)}
        </form>
        <div className="mb-6 flex flex-wrap gap-2">
          {cats.map((c) => <Link key={c.category} href={href({ category: c.category, page: undefined })} className={`rounded-full px-3 py-1 text-[12px] ${sp.category === c.category ? "bg-brand text-white" : "bg-mist text-ink/70 hover:text-brand"}`}>{c.category} · {c.n}</Link>)}
        </div>
        {posts.length === 0 ? <p className="py-16 text-center text-muted">Nothing here yet — try another topic.</p> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{posts.map((p) => <PostCard key={p.id} p={p} />)}</div>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3 text-sm">
            {page > 1 && <Link rel="prev" href={href({ page: page === 2 ? undefined : String(page - 1) })} className="rounded-full border border-line px-4 py-2 hover:border-brand">← Newer</Link>}
            <span className="text-muted">Page {page} of {pages}</span>
            {page < pages && <Link rel="next" href={href({ page: String(page + 1) })} className="rounded-full border border-line px-4 py-2 hover:border-brand">Older →</Link>}
          </nav>
        )}
      </div>
    </>
  );
}
