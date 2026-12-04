import { CalendarDays, MapPin, Users, Video } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { upcomingEvents } from "@/features/engine/events/queries";
import { RsvpButton } from "@/features/engine/events/RsvpButton";
import { BookMeetingForm } from "@/features/engine/team/TeamUI";
import { Badge, Img } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Meetings & events" };

export default async function EventsPage() {
  const { me } = await getEngine();
  const events = await upcomingEvents("entrepreneur", me.id);
  return (
    <>
      <PageHeader eyebrow="Grow · Learn with others" title="Meetings & events" description="Masterclasses, webinars and founder meetups to learn something new every week — plus a one-to-one growth meeting with our team whenever you need it." />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <section>
          {events.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line bg-white p-10 text-center text-[14px] text-muted">New masterclasses are announced every week — check back soon or book a growth meeting.</div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {events.map((e) => (
                <li key={e.id} className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-white transition hover:-translate-y-1 hover:shadow-lift">
                  <div className="relative aspect-[16/9] overflow-hidden bg-mist">
                    <Img src={e.image_path ?? undefined} alt="" className="size-full transition duration-700 group-hover:scale-105" />
                    <div className="absolute left-3 top-3 flex gap-1.5">
                      <Badge tone="glass" className="capitalize">{e.kind}</Badge>
                      <Badge tone={e.mode === "online" ? "brand" : "dark"}>{e.mode === "online" ? "Online" : "In person"}</Badge>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-brand">
                      <CalendarDays className="size-3.5" /> {formatDate(e.starts_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </p>
                    <h2 className="mt-1 font-display text-lg font-bold leading-snug">{e.title}</h2>
                    {e.summary && <p className="mt-1 line-clamp-3 text-[13.5px] text-muted">{e.summary}</p>}
                    <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
                      <span className="inline-flex items-center gap-1">{e.mode === "online" ? <Video className="size-3.5" /> : <MapPin className="size-3.5" />} {e.mode === "online" ? "Join from anywhere" : [e.venue, e.city].filter(Boolean).join(", ")}</span>
                      <span className="inline-flex items-center gap-1"><Users className="size-3.5" /> {Number(e.going)} going</span>
                    </p>
                    <div className="mt-auto flex items-center gap-3 pt-4">
                      <RsvpButton id={e.id} going={Boolean(Number(e.mine))} />
                      {Number(e.mine) > 0 && e.link_url && (
                        <a href={e.link_url} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-brand">Join link →</a>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="h-fit rounded-3xl bg-night p-6 text-white xl:sticky xl:top-6">
          <p className="eyebrow text-glow">One-to-one</p>
          <h2 className="mt-1 font-display text-2xl font-bold">Book a growth meeting</h2>
          <p className="mt-1 text-[13.5px] text-white/70">30 minutes with your Sky advisor on a call, video or chat — pricing, launch plans, leads, anything.</p>
          <div className="mt-4 rounded-2xl bg-white p-4 text-ink">
            <BookMeetingForm />
          </div>
        </aside>
      </div>
    </>
  );
}
