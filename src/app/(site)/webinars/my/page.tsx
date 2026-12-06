import type { Metadata } from "next";
import Link from "next/link";
import { Ticket } from "lucide-react";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";
import { requireRole } from "@/lib/session";
import { myRegistrations } from "@/features/webinars/queries";
import { LocalTime } from "@/features/webinars/components/LocalTime";
import { hasEnded } from "@/features/webinars/types";

export const metadata: Metadata = { title: "My webinar tickets", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MyWebinarsPage() {
  const s = await requireRole(["customer", "entrepreneur", "vendor", "retailer", "network", "franchise"], "/webinars/my");
  const regs = await myRegistrations(s);
  return (
    <div className="wrap max-w-3xl space-y-5 py-8 pb-24">
      <h1 className="font-display text-[30px] font-extrabold tracking-[-0.03em]">My webinar tickets</h1>
      {!regs.length ? (
        <EmptyState icon={<Ticket className="size-6" />} title="No tickets yet" body="Save a seat at an upcoming webinar and it will show up here." action={<ButtonLink href="/webinars">Browse webinars</ButtonLink>} />
      ) : (
        <ul className="space-y-3">
          {regs.map((r) => (
            <li key={r.id}>
              <Link href={`/webinars/${r.w.slug}?t=${r.token}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 transition hover:shadow-card">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{r.w.title}</p>
                  <p className="text-[13px] text-muted"><LocalTime startsAt={r.w.starts_at} /></p>
                </div>
                <Badge tone={r.status === "waitlist" ? "warn" : r.pay_status === "pending" ? "warn" : hasEnded(r.w) ? "muted" : "ok"}>
                  {r.status === "waitlist" ? "Waiting list" : r.pay_status === "pending" ? "Pay to confirm" : hasEnded(r.w) ? (r.attended ? "Attended" : "Finished") : "Registered"}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
