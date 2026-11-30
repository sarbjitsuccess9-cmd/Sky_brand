import Link from "next/link";
import { Clock, PlayCircle, Users } from "lucide-react";
import { query } from "@/lib/db";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { listStorefronts } from "@/features/catalog/queries";
import { parseSettings } from "@/features/storefront/types";
import { Badge, Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

export const metadata = { title: "Learn" };

type Tutorial = { id: number; slug: string; title: string; summary: string | null; category: string; level: string; duration_min: number; video_url: string | null; thumbnail: string | null };

export default async function LearnPage() {
  const { me } = await getEngine();
  const [tutorials, feed] = await Promise.all([
    query<Tutorial>("SELECT id, slug, title, summary, category, level, duration_min, video_url, thumbnail FROM tutorials WHERE status = 1 ORDER BY sort_order, id"),
    listStorefronts(12),
  ]);
  const [hero, ...rest] = tutorials;
  const others = feed.filter((f) => f.user_id !== me.id);

  return (
    <>
      <PageHeader eyebrow="Grow · Learn" title="Learn what works" description="Short lessons from people running real businesses on Sky — and live storefronts you can learn from." />

      {hero && (
        <section className="mb-5 grid overflow-hidden rounded-3xl bg-night text-white lg:grid-cols-[1.3fr_1fr]">
          <div className="relative aspect-video lg:aspect-auto lg:min-h-[320px]">
            {hero.video_url ? (
              <video src={hero.video_url} poster={hero.thumbnail ?? media.video.presenter.poster} controls playsInline preload="none" className="absolute inset-0 size-full object-cover" />
            ) : (
              <Img src={hero.thumbnail ?? ""} alt="" className="absolute inset-0 size-full" />
            )}
          </div>
          <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
            <Badge tone="glass">Start here · {hero.duration_min} min</Badge>
            <h2 className="font-display text-3xl font-bold leading-tight tracking-tight">{hero.title}</h2>
            <p className="text-[15px] text-white/70">{hero.summary}</p>
            <Link href={`/learn/${hero.slug}`} className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-glow">
              <PlayCircle className="size-4" /> Open the lesson
            </Link>
          </div>
        </section>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {rest.map((t) => (
          <Link key={t.id} href={`/learn/${t.slug}`} className="group overflow-hidden rounded-2xl border border-line bg-white transition hover:-translate-y-1 hover:shadow-lift">
            <div className="relative aspect-[16/10] overflow-hidden bg-mist">
              <Img src={t.thumbnail ?? ""} alt="" className="size-full transition duration-700 group-hover:scale-105" />
              <Badge tone="light" className="absolute left-3 top-3">{t.category}</Badge>
            </div>
            <div className="p-4">
              <p className="font-semibold leading-snug group-hover:text-brand">{t.title}</p>
              <p className="mt-1 line-clamp-2 text-[13px] text-muted">{t.summary}</p>
              <p className="mt-3 flex items-center gap-3 text-[12px] text-faint">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> {t.duration_min} min</span>
                <span className="capitalize">{t.level}</span>
              </p>
            </div>
          </Link>
        ))}
      </div>

      <Panel title="Businesses like yours" description="Open a live Sky storefront to see how other founders present their products.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {others.map((f) => {
            const s = parseSettings(f.settings);
            return (
              <a key={f.user_id} href={`/store/${f.subdomain}`} target="_blank" rel="noreferrer" className="group flex gap-3 rounded-2xl border border-line p-3 transition hover:border-brand/30 hover:shadow-card">
                <Img src={s.heroImage} alt="" className="size-20 shrink-0 rounded-xl bg-mist" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Img src={f.profile_image ?? ""} alt="" className="size-6 rounded-md bg-mist" />
                    <p className="truncate font-semibold group-hover:text-brand">{f.business_name}</p>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[12.5px] text-muted">{s.headline}</p>
                  <p className="mt-1 flex items-center gap-1 text-[11.5px] text-faint">
                    {f.business_city} · {f.product_count} products · <Users className="size-3" /> {f.order_count} orders
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      </Panel>
    </>
  );
}
