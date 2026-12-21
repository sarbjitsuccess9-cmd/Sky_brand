import Link from "next/link";
import { Inbox, Phone } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { Badge } from "@/components/ui/Bits";
import { bookingCounts, getModels, listBookings } from "@/features/models/server";
import { STATUS_TONE, statusWord } from "@/features/models/models";
import { showDate, showWhen } from "@/features/models/calc";
import { GateCheck, QuoteForm, RenewButton, StatusButton } from "@/features/models/components/BookingControls";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Bookings & requests" };
const wa = (p: string) => `https://wa.me/${p.replace(/\D/g, "").replace(/^(?=\d{10}$)/, "91")}`;
type Pax = { name: string; age: number | null; gender: string };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ status?: string; slot?: string; offer?: string }> }) {
  const { me } = await getEngine();
  const sp = await searchParams;
  const slotId = Number(sp.slot) || undefined;
  const [{ models }, counts, rows] = await Promise.all([
    getModels(me.id), bookingCounts(me.id),
    listBookings(me.id, { status: sp.status, slotId, offerId: Number(sp.offer) || undefined }),
  ]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const gate = models.includes("route") || models.includes("tickets") || models.includes("slots");
  const tabs: [string, string][] = [["", `All · ${total}`], ["requested", `New · ${counts.requested ?? 0}`], ["confirmed", `Confirmed · ${counts.confirmed ?? 0}`], ["quoted", `Quoted · ${counts.quoted ?? 0}`], ["accepted", `Accepted · ${counts.accepted ?? 0}`], ["checked_in", `Checked in · ${counts.checked_in ?? 0}`], ["cancelled", `Cancelled · ${counts.cancelled ?? 0}`]];
  const seats = rows.filter((r) => ["requested", "confirmed", "checked_in"].includes(r.status)).reduce((n, r) => n + r.qty, 0);
  return (
    <>
      <PageHeader eyebrow="Run" title={slotId ? "Manifest" : "Bookings & requests"}
        description={slotId ? `${rows.length} booking(s) · ${seats} ${rows[0]?.kind === "route" ? "passengers" : "people"} on this one.` : "Everything customers booked or asked for on your store. New ones also arrive in your Inbox."}
        actions={slotId ? <Link href="/engine/bookings" className="text-[13px] font-semibold text-brand">← All bookings</Link> : undefined} />
      {gate && !slotId && <Panel className="mb-5" title="Gate & boarding check" description="Type or scan the code on the customer's booking page. A code works once."><GateCheck /></Panel>}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {tabs.map(([k, l]) => (
          <Link key={k} href={k ? `/engine/bookings?status=${k}` : "/engine/bookings"} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1", (sp.status ?? "") === k ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-brand")}>{l}</Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="grid place-items-center rounded-3xl border border-dashed border-line bg-white p-12 text-center">
          <Inbox className="size-8 text-brand" /><p className="mt-3 font-semibold">Nothing here yet</p>
          <p className="mt-1 max-w-sm text-[13px] text-muted">Share your store link. Every booking, enquiry and quote request lands here and in your Inbox.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((b) => {
            const pax = (b.details.passengers as Pax[] | undefined) ?? [];
            const open = ["requested", "confirmed"].includes(b.status);
            return (
              <li key={b.id} className={cn("rounded-2xl border bg-white p-4 sm:p-5", b.status === "requested" ? "border-brand/30 shadow-card" : "border-line")}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                      {b.name} <Badge tone={STATUS_TONE[b.status] ?? "muted"}>{statusWord(b.kind, b.status)}</Badge>
                      <span className="rounded-md bg-mist px-1.5 py-0.5 font-mono text-[12px] font-medium">{b.code}</span>
                    </p>
                    <p className="mt-0.5 text-[13.5px]">{b.offer_title}{b.kind === "route" && b.from_place ? ` · ${b.from_place} → ${b.to_place}` : ""}</p>
                    <p className="mt-1 text-[13px] text-muted">
                      {b.starts_at ? showWhen(b.starts_at) : b.date_from ? `${showDate(b.date_from)}${b.date_to ? ` → ${showDate(b.date_to)}` : ""}` : b.kind === "auction" ? "Auction result" : b.kind === "campaign" ? "Pledge" : b.kind === "menu" ? "Food order" : "Enquiry"}
                      {!["quote", "listing", "plan", "campaign", "auction"].includes(b.kind) ? ` · ${b.qty} ${b.kind === "route" ? "seat" : b.kind === "room" ? "unit" : b.kind === "menu" ? "item" : "ticket"}${b.qty > 1 ? "s" : ""}` : ""}
                      {b.tier ? ` · ${b.tier}` : ""}{b.seats ? ` · seats ${b.seats}` : ""}{b.slot_ref ? ` · ${b.slot_ref}` : ""}
                    </p>
                    {b.slot_status && b.slot_status !== "open" && <p className="mt-1 text-[12.5px] font-semibold text-sale">Departure is {b.slot_status}</p>}
                  </div>
                  <div className="text-right">
                    {b.quote_amount ? <p className="font-display text-lg font-bold">{formatINR(b.quote_amount)}<span className="block text-[11px] font-medium text-muted">quoted</span></p> : b.amount ? <p className="font-display text-lg font-bold">{formatINR(b.amount)}</p> : null}
                    <p className="text-[12px] text-faint">{showWhen(b.created_at)}</p>
                  </div>
                </div>
                {pax.length > 0 && (
                  <table className="mt-3 w-full text-left text-[13px]"><thead><tr className="text-[11px] uppercase tracking-wider text-faint"><th className="py-1">Passenger</th><th>Age</th><th>Gender</th></tr></thead>
                    <tbody>{pax.map((p, i) => <tr key={i} className="border-t border-line"><td className="py-1.5 font-medium">{p.name}</td><td>{p.age ?? "-"}</td><td>{p.gender || "-"}</td></tr>)}</tbody></table>
                )}
                {b.kind === "menu" && Array.isArray(b.details.items) && (
                  <ul className="mt-2 rounded-xl bg-mist px-3 py-2 text-[13px]">
                    {(b.details.items as { name: string; qty: number; price: number }[]).map((it, i) => <li key={i} className="flex justify-between"><span>{it.qty} × {it.name}</span><span>{formatINR(it.price * it.qty)}</span></li>)}
                  </ul>
                )}
                {Object.entries(b.details).filter(([k, v]) => !["passengers", "items", "bid_id"].includes(k) && v !== false && v !== "").map(([k, v]) => (
                  <p key={k} className="mt-1.5 text-[13px]"><span className="capitalize text-muted">{k.replace(/_/g, " ")}:</span> {String(v)}</p>
                ))}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <a href={`tel:${b.phone}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"><Phone className="size-3.5" /> {b.phone}</a>
                  <a href={wa(b.phone)} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-ok">WhatsApp</a>
                  {b.email && <a href={`mailto:${b.email}`} className="text-[13px] font-semibold text-muted">{b.email}</a>}
                  <span className="ml-auto flex flex-wrap gap-1.5">
                    {b.kind !== "quote" && b.status === "requested" && <StatusButton id={b.id} status="confirmed" label={b.kind === "menu" ? "Accept order" : b.kind === "plan" ? "Activate" : b.kind === "campaign" ? "Mark received" : b.kind === "auction" ? "Confirm sale" : "Confirm"} variant="primary" />}
                    {b.kind === "listing" && b.status === "requested" && <StatusButton id={b.id} status="completed" label="Mark answered" />}
                    {b.status === "confirmed" && ["menu", "auction"].includes(b.kind) && <StatusButton id={b.id} status="completed" label={b.kind === "menu" ? "Served / delivered" : "Handed over"} variant="primary" />}
                    {["plan"].includes(b.kind) && ["confirmed", "completed"].includes(b.status) && <RenewButton id={b.id} />}
                    {b.status === "confirmed" && !["menu", "auction", "plan", "campaign"].includes(b.kind) && <StatusButton id={b.id} status="checked_in" label={b.kind === "room" ? "Check in guest" : "Check in"} />}
                    {b.kind === "plan" && b.status === "confirmed" && <StatusButton id={b.id} status="completed" label="End membership" />}
                    {["checked_in", "accepted"].includes(b.status) && <StatusButton id={b.id} status="completed" label="Complete" />}
                    {(open || b.status === "quoted" || b.status === "accepted") && <StatusButton id={b.id} status="cancelled" label="Cancel" variant="danger" />}
                  </span>
                </div>
                {b.kind === "quote" && ["requested", "quoted"].includes(b.status) && <QuoteForm id={b.id} current={{ amount: b.quote_amount, note: b.quote_note, until: b.quote_until }} />}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
