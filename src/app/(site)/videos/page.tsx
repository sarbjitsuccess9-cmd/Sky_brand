import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { JsonLd, breadcrumbLd, itemListLd } from "@/features/seo/jsonld";
import { Kicker, Masthead } from "@/components/ui/Editorial";
import { formatDate } from "@/lib/format";
import { publicVideos } from "@/features/youtube/queries";

export const metadata = buildMetadata({
  title: "Videos: how to start and grow a business in India",
  description: "Short, practical videos from Sky Brand on starting a business, selling online, GST and Udyam, and growing a store. Watch here or on our YouTube channel.",
  path: "/videos",
  kicker: "Videos",
});

export const revalidate = 600; // cached; the admin screen revalidates it when a video is published

export default async function VideosPage() {
  const videos = await publicVideos(60);
  return (
    <>
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Videos", path: "/videos" }]), ...(videos.length ? [itemListLd("Sky Brand videos", videos.map((v) => ({ name: v.title, path: `/videos/${v.slug}` })))] : [])]} />
      <Masthead kicker="Videos" title="Learn it by" accent="watching it done" lede="Straight answers on starting and running a business in India: costs, paperwork, selling online." />
      <section className="wrap py-10">
        {videos.length === 0 ? (
          <p className="text-muted">New videos are on the way. Meanwhile, the <Link href="/blog" className="text-brand underline">guides</Link> cover the same ground.</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => (
              <li key={v.id}>
                <Link href={`/videos/${v.slug}`} className="group block overflow-hidden rounded-2xl border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lift">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`} alt="" width={480} height={360} loading="lazy" decoding="async" className="aspect-video w-full object-cover" />
                  <div className="p-4"><Kicker>{v.published_at ? formatDate(v.published_at) : "Video"}</Kicker><h2 className="mt-1 font-display text-lg font-bold leading-snug group-hover:text-brand">{v.title}</h2></div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
