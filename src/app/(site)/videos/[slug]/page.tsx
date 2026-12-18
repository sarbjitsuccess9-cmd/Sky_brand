import Link from "next/link";
import { notFound } from "next/navigation";
import { buildMetadata, fitDescription } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { absUrl } from "@/features/seo/site";
import { publicVideo, publicVideos } from "@/features/youtube/queries";

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 600;
export async function generateStaticParams() { return []; }

const firstLines = (d: string) => d.split("\n").filter(Boolean).slice(0, 2).join(" ");
const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export async function generateMetadata({ params }: Props) {
  const v = await publicVideo((await params).slug);
  if (!v) return { title: "Video not found", robots: { index: false } };
  return buildMetadata({ title: v.title, description: fitDescription(firstLines(v.description), v.title), path: `/videos/${v.slug}`, image: thumb(v.youtube_id!), kicker: "Video" });
}

export default async function VideoPage({ params }: Props) {
  const v = await publicVideo((await params).slug);
  if (!v) notFound();
  const more = (await publicVideos(7)).filter((m) => m.id !== v.id).slice(0, 3);
  const ld = {
    "@context": "https://schema.org", "@type": "VideoObject", name: v.title, description: v.description.slice(0, 5000),
    thumbnailUrl: [thumb(v.youtube_id!)], uploadDate: new Date(v.published_at ?? v.created_at).toISOString(),
    embedUrl: `https://www.youtube.com/embed/${v.youtube_id}`, inLanguage: v.language, url: absUrl(`/videos/${v.slug}`),
    publisher: { "@id": `${absUrl("/")}#organization` },
  };
  return (
    <>
      <JsonLd data={[ld, breadcrumbLd([{ name: "Home", path: "/" }, { name: "Videos", path: "/videos" }, { name: v.title, path: `/videos/${v.slug}` }])]} />
      <article className="wrap max-w-4xl py-10">
        <nav aria-label="Breadcrumb" className="text-[13px] text-muted"><Link href="/videos" className="hover:text-brand">Videos</Link></nav>
        <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl">{v.title}</h1>
        <div className="mt-6 aspect-video overflow-hidden rounded-2xl bg-night">
          <iframe src={`https://www.youtube-nocookie.com/embed/${v.youtube_id}`} title={v.title} loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" className="size-full" />
        </div>
        <div className="mt-6 whitespace-pre-line text-[16px] leading-[1.75] text-ink/85">{v.description.replace(/https?:\/\/\S+/g, (u) => u.replace(/^https?:\/\/(www\.)?/, ""))}</div>
        <p className="mt-6 text-[14px]"><a href={`https://www.youtube.com/watch?v=${v.youtube_id}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">Watch on YouTube</a> · <Link href="/start" className="font-semibold text-brand underline">Start your business on Sky Brand</Link></p>
        {more.length > 0 && (
          <section className="mt-10"><h2 className="font-display text-xl font-bold">More videos</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">{more.map((m) => <li key={m.id}><Link href={`/videos/${m.slug}`} className="block rounded-xl border border-line p-3 text-[14px] font-semibold hover:border-brand">{m.title}</Link></li>)}</ul>
          </section>
        )}
      </article>
    </>
  );
}
