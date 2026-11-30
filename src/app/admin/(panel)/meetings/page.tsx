import Link from "next/link";
import { CalendarClock, MessageSquare, Phone, Video } from "lucide-react";
import { listAdvisors, listMeetings } from "@/features/admin/queries";
import { LinkTabs, PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { MeetingForm } from "@/features/admin/components/MiscForms";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { MEETING_STATUSES, MEETING_TONE } from "@/features/admin/types";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Meetings" };

const MODE = { call: Phone, video: Video, chat: MessageSquare } as const;

function relative(dt: string) {
  const diff = new Date(dt.replace(" ", "T")).getTime() - Date.now();
  const abs = Math.abs(diff);
  const v = abs < 3_600_000 ? `${Math.max(1, Math.round(abs / 60_000))}m` : abs < 86_400_000 ? `${Math.round(abs / 3_600_000)}h` : `${Math.round(abs / 86_400_000)}d`;
  return diff >= 0 ? `in ${v}` : `${v} ago`;
}

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = MEETING_STATUSES.includes(sp.status as (typeof MEETING_STATUSES)[number]) ? sp.status : undefined;
  const [meetings, advisors, all] = await Promise.all([listMeetings(status), listAdvisors(), status ? listMeetings() : Promise.resolve(null)]);
  const everything = all ?? meetings;
  const count = (s: string) => everything.filter((m) => m.status === s).length;

  return (
    <div>
      <PageHeader title="Meetings" description="Calls, video sessions and chats entrepreneurs booked with the Sky team (eb_meetings). Confirming or cancelling messages them." />
      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <LinkTabs
            active={status ?? "all"}
            items={[
              { key: "all", label: "All", href: "/admin/meetings", count: everything.length },
              ...MEETING_STATUSES.map((s) => ({ key: s, label: s[0]!.toUpperCase() + s.slice(1), href: `/admin/meetings?status=${s}`, count: count(s) })),
            ]}
          />
          {meetings.length === 0 ? (
            <EmptyState icon={<CalendarClock className="size-5" />} title="No meetings here" />
          ) : (
            <ul className="space-y-2.5">
              {meetings.map((m) => {
                const Icon = MODE[m.mode as keyof typeof MODE] ?? Phone;
                const past = new Date(m.scheduled_at.replace(" ", "T")).getTime() < Date.now();
                return (
                  <li key={m.id} className={`rounded-2xl border bg-white p-4 ${m.status === "requested" ? "border-warn/40" : "border-line"}`}>
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold">{m.topic}</p>
                          <p className="text-[12px] text-muted">
                            <Link href={`/admin/entrepreneurs/${m.user_id}`} className="font-medium text-ink hover:text-brand">
                              {m.business_name ?? m.name}
                            </Link>{" "}
                            · {m.name} · {m.mode} · {formatDate(m.scheduled_at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{" "}
                            <span className={past ? "text-faint" : "font-medium text-brand"}>({relative(m.scheduled_at)})</span>
                          </p>
                          {m.notes && <p className="mt-1 text-[13px] text-muted">“{m.notes}”</p>}
                        </div>
                      </div>
                      <Badge tone={MEETING_TONE[m.status] ?? "muted"} className="capitalize">
                        {m.status}
                      </Badge>
                    </div>
                    <MeetingForm id={m.id} status={m.status} advisorId={m.advisor_id} scheduledAt={m.scheduled_at} advisors={advisors} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Panel title="Advisors" bodyClass="p-0">
          <ul className="divide-y divide-line">
            {advisors.map((a) => (
              <li key={a.id} className="px-4 py-3 text-[13px]">
                <p className="font-semibold">{a.name}</p>
                <p className="text-[12px] text-muted">{a.specialization}</p>
                <p className="mt-0.5 text-[12px] text-faint">{a.clients} entrepreneurs assigned</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
