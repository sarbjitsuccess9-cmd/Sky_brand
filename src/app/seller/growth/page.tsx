import { CalendarDays, CheckCircle2, Lightbulb, MapPin, PlayCircle, Trophy, Users, Video } from "lucide-react";
import { getSeller } from "@/features/seller/identity";
import { Badge, Card, EmptyState, PageHeader } from "@/features/seller/ui/kit";
import { learnItems, postsFeed, pulse, upcomingEvents } from "@/features/seller/growth/queries";
import { DeletePost, LikeButton, PostComposer, PulseCard, RsvpButton, TutorialGallery } from "@/features/seller/growth/components/GrowthUI";
import { resolveImage } from "@/lib/media";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Grow · Seller Hub" };

const KIND_LABEL = { webinar: "Webinar", workshop: "Workshop", expo: "Expo", meetup: "Meetup", sale: "Sale" } as const;

export default async function GrowthPage() {
  const seller = await getSeller();
  const [items, posts, events, questions] = await Promise.all([learnItems(), postsFeed(seller), upcomingEvents(seller), pulse(seller)]);
  const tips = items.filter((i) => i.kind === "tip");
  const practices = items.filter((i) => i.kind === "practice");
  const tutorials = items.filter((i) => i.kind === "tutorial");

  return (
    <>
      <PageHeader
        eyebrow="Grow"
        title="Ideas that make money — from sellers who've done it"
        subtitle="Revenue tips, best practices, video tutorials, upcoming events and what other sellers are posting this week."
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title={<span className="inline-flex items-center gap-2"><Lightbulb className="ph-primary size-4" /> Revenue tips</span>} subtitle="Small changes, measurable lifts" bodyClassName="pt-2">
          <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1">
            {tips.map((t) => (
              <article key={t.id} className="ph-surface group w-[260px] shrink-0 snap-start overflow-hidden rounded-2xl">
                <div className="relative h-28 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.thumbnail} alt="" className="size-full object-cover transition duration-500 group-hover:scale-105" />
                  {t.impact && (
                    <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-extrabold text-[#141824] shadow">{t.impact}</span>
                  )}
                </div>
                <div className="p-3">
                  <p className="ph-primary text-[10.5px] font-extrabold uppercase tracking-wider">{t.category}</p>
                  <h3 className="ph-strong mt-0.5 text-[14px] font-extrabold leading-snug">{t.title}</h3>
                  <p className="ph-muted mt-1 text-[12.5px] leading-relaxed">{t.summary}</p>
                  {t.body && (
                    <details className="mt-2 text-[12.5px]">
                      <summary className="ph-primary cursor-pointer font-bold">How to do it</summary>
                      <p className="ph-muted mt-1 leading-relaxed">{t.body}</p>
                    </details>
                  )}
                </div>
              </article>
            ))}
          </div>
        </Card>
        <PulseCard questions={questions} />
      </div>

      <section id="events" className="mt-6 scroll-mt-28">
        <h2 className="ph-strong mb-3 flex items-center gap-2 text-[18px] font-extrabold">
          <CalendarDays className="ph-primary size-5" /> Upcoming events
        </h2>
        {events.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {events.map((e) => {
              const d = new Date(e.starts_at);
              return (
                <article key={e.id} className="ph-card ph-rise overflow-hidden">
                  <div className="relative h-32">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={e.image} alt="" className="size-full object-cover" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <span className="absolute left-3 top-3 grid w-12 place-items-center rounded-xl bg-white py-1 text-center text-[#141824] shadow">
                      <span className="text-[10px] font-extrabold uppercase text-[#0a6ad8]">{d.toLocaleDateString("en-IN", { month: "short" })}</span>
                      <span className="text-[18px] font-extrabold leading-none">{d.getDate()}</span>
                    </span>
                    <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-white backdrop-blur">
                      {KIND_LABEL[e.kind]}
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="ph-strong text-[15px] font-extrabold leading-snug">{e.title}</h3>
                    {e.summary && <p className="ph-muted mt-1 line-clamp-2 text-[12.5px]">{e.summary}</p>}
                    <p className="ph-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                      <span className="inline-flex items-center gap-1">
                        {e.mode === "online" ? <Video className="size-3.5" /> : <MapPin className="size-3.5" />}
                        {e.mode === "online" ? "Online" : [e.venue, e.city].filter(Boolean).join(", ")}
                      </span>
                      <span>{d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" /> {e.attendees} going
                      </span>
                    </p>
                    <div className="mt-3">
                      <RsvpButton eventId={e.id} going={Boolean(e.going)} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Card>
            <EmptyState icon={<CalendarDays className="size-6" />} title="No events scheduled" body="New webinars and buyer meets are announced here first." />
          </Card>
        )}
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section>
          <h2 className="ph-strong mb-3 flex items-center gap-2 text-[18px] font-extrabold">
            <PlayCircle className="ph-primary size-5" /> Tutorials
          </h2>
          <TutorialGallery items={tutorials} />
        </section>
        <Card title={<span className="inline-flex items-center gap-2"><CheckCircle2 className="size-4" style={{ color: "var(--phoenix-success)" }} /> Seller best practices</span>} subtitle="What top-rated sellers do every week">
          <ol className="space-y-3">
            {practices.map((p, k) => (
              <li key={p.id} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-extrabold" style={{ background: "rgba(var(--phoenix-success-rgb), .14)", color: "var(--phoenix-success)" }}>
                  {k + 1}
                </span>
                <div>
                  <p className="ph-strong text-[13.5px] font-extrabold">{p.title}</p>
                  <p className="ph-muted text-[12.5px] leading-relaxed">{p.summary}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <section className="mt-6">
        <h2 className="ph-strong mb-3 flex items-center gap-2 text-[18px] font-extrabold">
          <Trophy className="ph-primary size-5" /> Newest from sellers
        </h2>
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-3 lg:sticky lg:top-28 lg:self-start">
            <PostComposer name={seller.shop || seller.name} />
            <p className="ph-muted px-1 text-[12px]">Share a product photo, a win or a tip. Posts are visible to every Sky Brand seller.</p>
          </div>
          <div className="columns-1 gap-4 sm:columns-2 2xl:columns-3 [&>*]:mb-4">
            {posts.map((p) => (
              <article key={p.id} className="ph-card ph-rise break-inside-avoid overflow-hidden">
                {p.media_path &&
                  (p.kind === "video" ? (
                    <video src={p.media_path} poster={p.poster_path ? resolveImage(p.poster_path) : undefined} controls muted playsInline preload="metadata" className="aspect-video w-full bg-black object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={resolveImage(p.media_path)} alt="" loading="lazy" className="w-full object-cover" />
                  ))}
                <div className="p-4">
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={resolveImage(p.author_avatar)} alt="" className="size-8 rounded-full object-cover" style={{ background: "var(--phoenix-gray-100)" }} />
                    <div className="min-w-0">
                      <p className="ph-strong truncate text-[13px] font-extrabold">{p.author_name}</p>
                      <p className="ph-faint text-[11.5px]">
                        {[p.author_city, timeAgo(p.created_at)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <Badge tone={p.kind === "win" ? "success" : p.kind === "tip" ? "warning" : p.kind === "video" ? "info" : "primary"} className="ml-auto">
                      {p.kind}
                    </Badge>
                  </div>
                  <h3 className="ph-strong mt-3 text-[14.5px] font-extrabold leading-snug">{p.title}</h3>
                  {p.body && <p className="ph-muted mt-1 whitespace-pre-line text-[13px] leading-relaxed">{p.body}</p>}
                  <div className="mt-3 flex items-center gap-1">
                    <LikeButton postId={p.id} likes={p.likes} liked={Boolean(p.liked)} />
                    {Boolean(p.mine) && <DeletePost postId={p.id} />}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
