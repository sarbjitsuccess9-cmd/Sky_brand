import Link from "next/link";
import { CalendarClock, CheckCircle2, Clock, Gift, UsersRound } from "lucide-react";
import { Badge, EmptyState, Img } from "@/components/ui/Bits";
import { LinkTabs, PageHeader, Panel, StatCard } from "@/features/admin/components/AdminUI";
import { formatDate, formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { adminBookingCounts, adminListBookings, adminListExperts, freeWindowDays } from "@/features/experts/queries";
import { BOOKING_STATUSES, platformLabel, typeLabel } from "@/features/experts/types";
import { BookingAdminForm, ExpertFlagToggle, FreeWindowForm, PlatformPricesForm } from "@/features/experts/components/ExpertAdminForms";
import { PlatformIcon } from "@/features/experts/components/PlatformIcon";
import { ListingReview } from "@/features/experts/components/ListingReview";
import { pendingListings } from "@/features/experts/listingQueries";

export const metadata = { title: "Experts" };

const TONE = { requested: "warn", confirmed: "brand", done: "ok", cancelled: "muted" } as const;
const ROLE_LABEL: Record<string, string> = {
  customer: "Shopper",
  entrepreneur: "Entrepreneur",
  vendor: "B2B seller",
  retailer: "Retail seller",
  network: "Network member",
  franchise: "Franchise",
};

export default async function AdminExpertsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole("admin", "/admin/experts");
  const sp = await searchParams;
  const status = BOOKING_STATUSES.includes(sp.status as (typeof BOOKING_STATUSES)[number]) ? sp.status : undefined;
  const [bookings, counts, experts, days, pending] = await Promise.all([adminListBookings(status), adminBookingCounts(), adminListExperts(), freeWindowDays(), pendingListings()]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Experts"
        description="Consultants members can book (consultants, consultant_platforms) and every session request (consultant_bookings)."
        actions={
          <Link href="/experts" target="_blank" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[13px] font-semibold ring-1 ring-line hover:ring-ink">
            View directory ↗
          </Link>
        }
      />
      {pending.length > 0 && (
        <Panel title={`New consultancy listings to review (${pending.length})`} className="mb-5">
          <ul className="divide-y divide-line">
            {pending.map((l) => (
              <li key={l.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row">
                <Img src={l.photo ?? undefined} alt="" className="size-16 shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1 space-y-1 text-[13px]">
                  <p className="text-[14px] font-semibold">
                    {l.name} · <span className="font-normal text-muted">{l.title}</span>
                  </p>
                  <p className="text-muted">
                    {typeLabel(l.type)} · {l.specialty} · {l.city ?? "—"} · {l.years_experience} yrs · {ROLE_LABEL[l.owner_role] ?? l.owner_role} #{l.owner_id} · {l.phone} · {l.email}
                  </p>
                  <p className="line-clamp-2">{l.bio}</p>
                  <p className="flex flex-wrap gap-2">
                    {l.platforms.map((p) => (
                      <Badge key={p.platform} tone="muted">
                        {platformLabel(p.platform)} · {formatINR(p.price_per_hour)}/hr
                      </Badge>
                    ))}
                  </p>
                  <ListingReview id={l.id} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Waiting for you" value={counts.requested ?? 0} icon={<Clock className="size-4" />} tone="warn" href="/admin/experts?status=requested" />
        <StatCard label="Confirmed" value={counts.confirmed ?? 0} icon={<CalendarClock className="size-4" />} href="/admin/experts?status=confirmed" />
        <StatCard label="Done" value={counts.done ?? 0} icon={<CheckCircle2 className="size-4" />} tone="ok" href="/admin/experts?status=done" />
        <StatCard label="Experts live" value={`${experts.filter((e) => e.is_active).length}/${experts.length}`} icon={<UsersRound className="size-4" />} tone="dark" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_440px]">
        <div className="min-w-0">
          <LinkTabs
            active={status ?? "all"}
            items={[
              { key: "all", label: "All", href: "/admin/experts", count: all },
              ...BOOKING_STATUSES.map((s) => ({ key: s, label: s[0]!.toUpperCase() + s.slice(1), href: `/admin/experts?status=${s}`, count: counts[s] ?? 0 })),
            ]}
          />
          {bookings.length === 0 ? (
            <EmptyState icon={<CalendarClock className="size-5" />} title="No bookings here" body="Members book from /experts — requests land here." />
          ) : (
            <ul className="space-y-2.5">
              {bookings.map((b) => (
                <li key={b.id} className={`rounded-2xl border bg-white p-4 ${b.status === "requested" ? "border-warn/40" : "border-line"}`}>
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 gap-3">
                      <Img src={b.photo ?? undefined} alt={b.name} className="size-11 shrink-0 rounded-xl" />
                      <div className="min-w-0">
                        <p className="font-semibold">{b.topic}</p>
                        <p className="text-[12px] text-muted">
                          <span className="font-medium text-ink">{b.user_name ?? `#${b.user_id}`}</span> ({ROLE_LABEL[b.user_role] ?? b.user_role}
                          {b.user_email ? ` · ${b.user_email}` : ""}
                          {b.contact_phone ? ` · ${b.contact_phone}` : ""}) → <span className="font-medium text-ink">{b.name}</span>
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-muted">
                          <span className="inline-flex items-center gap-1">
                            <PlatformIcon platform={b.platform} className="size-3.5 text-brand" /> {platformLabel(b.platform)}
                          </span>
                          <span>{formatDate(b.scheduled_at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {b.duration_min} min</span>
                          <span className="font-semibold text-ink">{b.is_free ? "Free first session" : formatINR(b.price_quoted)}</span>
                          {b.paid_at && <Badge tone="ok">Paid online</Badge>}
                        </p>
                        {b.notes && <p className="mt-1 text-[13px] text-muted">“{b.notes}”</p>}
                      </div>
                    </div>
                    <Badge tone={TONE[b.status]} className="capitalize">
                      {b.status}
                    </Badge>
                  </div>
                  <BookingAdminForm id={b.id} status={b.status} note={b.staff_note} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <Panel title="Free first session">
            <p className="mb-3 flex items-start gap-2 text-[12px] text-muted">
              <Gift className="mt-0.5 size-4 shrink-0 text-ok" /> New members get one free session (up to 60 min) with experts that offer it, for this many days after they join.
            </p>
            <FreeWindowForm days={days} />
          </Panel>
          <Panel title={`Experts (${experts.length})`} bodyClass="p-0">
            <ul className="divide-y divide-line">
              {experts.map((e) => (
                <li key={e.id} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Img src={e.photo ?? undefined} alt={e.name} className="size-10 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/experts/${e.slug}`} target="_blank" className="block truncate text-[13px] font-semibold hover:text-brand">
                        {e.name}
                      </Link>
                      <p className="truncate text-[11px] text-muted">
                        {typeLabel(e.type)} · {e.open_bookings} open · from{" "}
                        {e.platforms.filter((p) => p.is_active).length ? formatINR(Math.min(...e.platforms.filter((p) => p.is_active).map((p) => p.price_per_hour))) : "—"}/hr
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <ExpertFlagToggle id={e.id} flag="is_active" on={e.is_active} onLabel="Live" offLabel="Hidden" />
                      <ExpertFlagToggle id={e.id} flag="free_first_session" on={e.free_first_session} onLabel="Free 1st" offLabel="Paid 1st" />
                    </div>
                  </div>
                  <details className="group mt-2">
                    <summary className="cursor-pointer list-none text-[12px] font-semibold text-brand marker:hidden">Platforms &amp; hourly prices ▾</summary>
                    <div className="mt-2">
                      <PlatformPricesForm id={e.id} platforms={e.platforms} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
