import { CalendarClock, Mail, MessageSquare, Phone, Video, X } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { listMeetings, myAdvisor, readThread } from "@/features/engine/team/queries";
import { assignAdvisorAction, cancelMeetingAction } from "@/features/engine/team/actions";
import { BookMeetingForm, ChatThread } from "@/features/engine/team/TeamUI";
import { Badge, Img } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Team & chat" };

const MODE_ICON = { call: Phone, video: Video, chat: MessageSquare } as const;
const TONE = { requested: "warn", confirmed: "brand", done: "ok", cancelled: "muted" } as const;

export default async function TeamPage() {
  const { me } = await getEngine();
  const [advisor, meetings, messages] = await Promise.all([myAdvisor(me.id), listMeetings(me.id), readThread(me.id)]);
  const now = Date.now();
  const upcoming = meetings.filter((m) => new Date(m.scheduled_at.replace(" ", "T")).getTime() >= now && (m.status === "requested" || m.status === "confirmed")).reverse();
  const past = meetings.filter((m) => !upcoming.includes(m));

  return (
    <>
      <PageHeader eyebrow="Grow · Team" title="Your Sky team" description="A real person who knows your business. Book a call, a video meeting, or just text." />
      <div className="grid gap-5 xl:grid-cols-[360px_1fr] [&>*]:min-w-0">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-3xl bg-night text-white">
            {advisor ? (
              <>
                <div className="relative h-48">
                  <Img src={advisor.photo} alt={advisor.name} className="absolute inset-0 size-full" loading="eager" />
                  <div className="absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent" />
                  <Badge tone="glass" className="absolute left-4 top-4">Your advisor</Badge>
                </div>
                <div className="-mt-8 space-y-3 p-5 pt-0">
                  <div className="relative">
                    <p className="font-display text-2xl font-bold">{advisor.name}</p>
                    <p className="text-[13px] text-white/60">{advisor.specialization}</p>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-white/80">
                    {advisor.phone && (
                      <li className="flex items-center gap-2">
                        <Phone className="size-4 text-glow" /> <span className="select-all">{advisor.phone}</span>
                      </li>
                    )}
                    <li className="flex items-center gap-2">
                      <Mail className="size-4 text-glow" /> <span className="select-all">{advisor.email}</span>
                    </li>
                  </ul>
                </div>
              </>
            ) : (
              <div className="p-6">
                <p className="eyebrow text-glow">Free with every plan</p>
                <p className="mt-2 font-display text-2xl font-bold">Get your own advisor</p>
                <p className="mt-1 text-[14px] text-white/65">Documents, storefront, pricing, marketplaces — one person who knows your story.</p>
                <form action={assignAdvisorAction} className="mt-4">
                  <Button type="submit" variant="light" arrow>Assign my advisor</Button>
                </form>
              </div>
            )}
          </section>

          <Panel title="Book a meeting">
            <BookMeetingForm />
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Messages" description={advisor ? `Text-only chat with ${advisor.name.split(" ")[0]} and the Sky team.` : "Text-only chat with the Sky team."} bodyClass="p-0">
            <ChatThread messages={messages} me={me.name} advisor={advisor?.name ?? "Sky team"} />
          </Panel>

          <Panel title="Meetings" bodyClass="p-0">
            {meetings.length === 0 ? (
              <p className="p-5 text-[14px] text-muted">No meetings yet. Book your first one — it&apos;s free.</p>
            ) : (
              <ul className="divide-y divide-line">
                {[...upcoming, ...past].map((m) => {
                  const Icon = MODE_ICON[m.mode];
                  const isUpcoming = upcoming.includes(m);
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-5 py-3.5">
                      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${isUpcoming ? "bg-brand text-white" : "bg-mist text-muted"}`}>
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold">{m.topic}</p>
                        <p className="flex items-center gap-1.5 text-[12px] text-muted">
                          <CalendarClock className="size-3.5" />
                          {formatDate(m.scheduled_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                          {m.advisor ? ` · ${m.advisor}` : ""}
                        </p>
                      </div>
                      <Badge tone={TONE[m.status]}>{m.status}</Badge>
                      {isUpcoming && (
                        <form action={cancelMeetingAction}>
                          <input type="hidden" name="id" value={m.id} />
                          <button className="grid size-8 place-items-center rounded-full text-faint hover:bg-sale/10 hover:text-sale" aria-label={`Cancel ${m.topic}`}>
                            <X className="size-4" />
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
