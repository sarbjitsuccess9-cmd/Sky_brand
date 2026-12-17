import { buildMetadata } from "@/features/seo/metadata";
import { listPosts } from "@/features/seo/queries";
import { PageHero, PostCard } from "@/features/seo/components/Parts";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";

export const metadata = buildMetadata({ title: "Vlogs — business how-tos with a written version", description: "Short videos on starting and growing a business in India. Every vlog comes with a summary, key takeaways and a full transcript.", path: "/blog/vlogs", kicker: "Vlogs" });

export default async function Vlogs() {
  const posts = await listPosts({ type: "vlog", limit: 24 });
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blog" }, { name: "Vlogs", path: "/blog/vlogs" }])} />
      <PageHero eyebrow="Vlogs" title="Watch it. Or just" accent="read it." intro="Each vlog has a summary, key takeaways and the full transcript right next to the video." crumbs={[{ name: "Home", href: "/" }, { name: "Blog", href: "/blog" }, { name: "Vlogs" }]} />
      <div className="wrap py-8">
        {posts.length === 0 ? <p className="py-16 text-center text-muted">Vlogs are on their way.</p> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{posts.map((p) => <PostCard key={p.id} p={p} />)}</div>}
      </div>
    </>
  );
}

// Public page: built once and shared by every visitor (ISR), refreshed in the background every 600s and right away when staff edit it
// (revalidatePath in the admin actions / src/lib/publicCache.ts). Must stay free of cookies()/headers(): personal bits belong in client islands.
export const revalidate = 600;
