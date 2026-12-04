import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Gift, UsersRound } from "lucide-react";
import { Badge, Img } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { cn } from "@/lib/utils";
import { freeSessionStatus, myBookings } from "@/features/experts/queries";
import { platformLabel } from "@/features/experts/types";
import { CancelBooking } from "@/features/experts/components/CancelBooking";
import { PlatformIcon } from "@/features/experts/components/PlatformIcon";
import { PayButton } from "@/features/payments/components/PayButton";
import { LiveChatButton } from "@/features/support/components/SupportActions";

export const metadata: Metadata = { title: "My expert sessions" };

const TONE = { requested: "warn", confirmed: "brand", done: "ok", cancelled: "muted" } as const;
const LABEL = { requested: "Waiting for confirmation", confirmed: "Confirmed", done: "Done", cancelled: "Cancelled" } as const;

export default async function MyBookingsPage() {
  const s = await requireRole(["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"], "/experts/bookings");
  const [bookings, free] = await Promise.all([myBookings(s), freeSessionStatus(s)]);
  const upcoming = bookings.filter((b) => b.status === "requested" || b.status === "confirmed");
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <div className="wrap space-y-8 pb-20 pt-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand">Experts</p>
          <h1 className="mt-1 font-display text-[34px] font-extrabold tracking-[-0.03em] sm:text-[42px]">My sessions</h1>
          <p className="text-[14px] text-muted">Every call, Zoom, face-to-face meeting and chat you&apos;ve booked.</p>
        </div>
        <Link href="/experts" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-glow hover:bg-brand-600">
          <UsersRound className="size-4" /> Find an expert
        </Link>
      </div>

      {free.eligible && (
        <div className="flex items-center gap-3 rounded-2xl bg-ok/10 p-4 ring-1 ring-ok/20">
          <Gift className="size-5 shrink-0 text-ok" />
          <p className="text-[14px]">
            <span className="font-semibold">Your first session is still free</span> — {free.daysLeft > 0 ? `${free.daysLeft} day${free.daysLeft === 1 ? "" : "s"} left to use it.` : "today is the last day."}
          </p>
        </div>
      )}

      {bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line p-10 text-center">
          <CalendarClock className="mx-auto size-8 text-faint" />
          <p className="mt-3 font-display text-xl font-bold">No sessions yet</p>
          <p className="mt-1 text-[14px] text-muted">Stuck on a form, a price or a plan? A real person can help today.</p>
          <Link href="/experts" className="mt-4 inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white">
            Meet the experts
          </Link>
        </div>
      ) : (
        [
          ["Upcoming", upcoming],
          ["Earlier", past],
        ].map(([title, list]) =>
          (list as typeof bookings).length ? (
            <section key={title as string}>
              <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-faint">{title as string}</h2>
              <ul className="space-y-3">
                {(list as typeof bookings).map((b) => (
                  <li key={b.id} className={cn("flex flex-col gap-4 rounded-2xl border bg-white p-4 sm:flex-row sm:items-center", b.status === "confirmed" ? "border-brand/30" : "border-line")}>
                    <Link href={`/experts/${b.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Img src={b.photo ?? undefined} alt={b.name} className="size-14 shrink-0 rounded-2xl" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{b.topic}</p>
                        <p className="truncate text-[13px] text-muted">
                          {b.name} · {b.title}
                        </p>
                        {b.staff_note && <p className="mt-0.5 text-[12px] text-brand">Note from Sky: {b.staff_note}</p>}
                      </div>
                    </Link>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
                      <span className="inline-flex items-center gap-1.5 text-ink">
                        <PlatformIcon platform={b.platform} className="size-4 text-brand" /> {platformLabel(b.platform)}
                      </span>
                      <span className="text-muted">
                        {formatDate(b.scheduled_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {b.duration_min} min
                      </span>
                      <span className="font-semibold">{b.is_free ? "Free" : formatINR(b.price_quoted)}</span>
                      <Badge tone={TONE[b.status]}>{LABEL[b.status]}</Badge>
                      {b.paid_at && <Badge tone="ok">Paid</Badge>}
                      {b.status === "confirmed" && !b.is_free && !b.paid_at && b.price_quoted > 0 && (
                        <PayButton
                          input={{ purpose: "expert_session", refId: String(b.id), amount: b.price_quoted, description: `Session with ${b.name}` }}
                          label={`Pay ${formatINR(b.price_quoted)}`}
                          size="sm"
                        />
                      )}
                      {(b.status === "requested" || b.status === "confirmed") && !b.paid_at && <CancelBooking id={b.id} />}
                      {b.paid_at && b.status === "confirmed" && <LiveChatButton topic="expert" context={`my paid session #${b.id}`} label="Reschedule" variant="ghost" className="h-8 px-3 text-[13px]" />}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )
      )}
    </div>
  );
}
