import Link from "next/link";
import { CalendarClock, Inbox, Mail, MessageCircle, Phone } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { enquiryCounts, listEnquiries } from "@/features/engine/enquiries/queries";
import { EnquiryStatus } from "@/features/engine/enquiries/EnquiryStatus";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Enquiries" };

const KIND: Record<string, string> = { booking: "Appointment", table: "Table booking", prescription: "Prescription", quote: "Bulk quote", demo: "Demo request", general: "Message" };
const TONE = { new: "warn", contacted: "brand", closed: "muted" } as const;
const wa = (p: string) => `https://wa.me/${p.replace(/\D/g, "").replace(/^(?=\d{10}$)/, "91")}`;

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { me } = await getEngine();
  const { status } = await searchParams;
  const [rows, counts] = await Promise.all([listEnquiries(me.id, status), enquiryCounts(me.id)]);
  const tabs = [
    ["", "All", Object.values(counts).reduce((a, b) => a + b, 0)],
    ["new", "New", counts.new ?? 0],
    ["contacted", "Contacted", counts.contacted ?? 0],
    ["closed", "Closed", counts.closed ?? 0],
  ] as const;
  return (
    <>
      <PageHeader eyebrow="Run · Storefront" title="Enquiries" description="Bookings, table reservations, prescriptions, bulk quotes and demo requests from your storefront. Reply fast — the first business to call usually wins." />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {tabs.map(([k, l, n]) => (
          <Link key={k} href={k ? `/engine/enquiries?status=${k}` : "/engine/enquiries"} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1", (status ?? "") === k ? "bg-ink text-white ring-ink" : "bg-white ring-line")}>
            {l} · {n}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="grid place-items-center rounded-3xl border border-dashed border-line bg-white p-12 text-center">
          <Inbox className="size-8 text-brand" />
          <p className="mt-3 font-semibold">No enquiries yet</p>
          <p className="mt-1 max-w-sm text-[13px] text-muted">Share your storefront link on WhatsApp and Instagram — every booking or quote request lands here.</p>
          <Link href="/engine/storefront" className="mt-4 text-[13px] font-semibold text-brand">Open my storefront →</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((e) => (
            <li key={e.id} className={cn("rounded-2xl border bg-white p-4 sm:p-5", e.status === "new" ? "border-brand/30 shadow-card" : "border-line")}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                    {e.name} <Badge tone="muted">{KIND[e.kind] ?? e.kind}</Badge> <Badge tone={TONE[e.status]}>{e.status}</Badge>
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px] text-muted">
                    <span>{formatDate(e.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                    {e.preferred_at && <span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5" /> wants {formatDate(e.preferred_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>}
                    {e.quantity && <span>Qty: {e.quantity}</span>}
                  </p>
                  {e.message && <p className="mt-2 whitespace-pre-wrap text-[14px]">{e.message}</p>}
                </div>
                <EnquiryStatus id={e.id} status={e.status} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {e.phone && (
                  <>
                    <a href={`tel:${e.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white"><Phone className="size-3.5" /> Call {e.phone}</a>
                    <a href={wa(e.phone)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25d366] px-4 text-[13px] font-semibold text-white"><MessageCircle className="size-3.5" /> WhatsApp</a>
                  </>
                )}
                {e.email && <a href={`mailto:${e.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold"><Mail className="size-3.5" /> Email</a>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
