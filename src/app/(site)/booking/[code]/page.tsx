import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { AlertTriangle, CheckCircle2, Clock, Printer } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { bookingByCode, getOffer } from "@/features/models/server";
import { STATUS_TONE, statusWord } from "@/features/models/models";
import { showDate, showWhen } from "@/features/models/calc";
import { CustomerActions } from "@/features/models/components/BookingActions";
import { formatINR } from "@/lib/format";

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };
type Pax = { name: string; age: number | null; gender: string };

export default async function BookingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await bookingByCode(code);
  if (!b) notFound();
  const offer = await getOffer(b.eb_vendor_id, b.offer_id);
  const qr = await QRCode.toString(b.code, { type: "svg", margin: 1, width: 168, color: { dark: "#0b1220", light: "#ffffff" } });
  const pax = (b.details.passengers as Pax[] | undefined) ?? [];
  const active = ["requested", "confirmed", "checked_in", "accepted"].includes(b.status);
  const cancelled = b.slot_status === "cancelled" || b.status === "cancelled";
  const when = b.starts_at ? showWhen(b.starts_at) : b.date_from ? `${showDate(b.date_from)}${b.date_to ? ` to ${showDate(b.date_to)}` : ""}` : null;
  return (
    <div className="wrap max-w-3xl py-8 sm:py-12">
      <p className="eyebrow text-brand">{b.brand}</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
        {b.kind === "menu" && (b.status === "confirmed" || b.status === "completed") ? (b.status === "completed" ? "Enjoy your meal." : "Your order is accepted.") : b.kind === "menu" ? "Order received." : b.kind === "plan" && b.status === "confirmed" ? "You're a member." : b.kind === "plan" ? "Membership requested." : b.kind === "campaign" ? "Thank you for your pledge." : b.kind === "auction" ? "You won this lot." : b.status === "confirmed" || b.status === "checked_in" || b.status === "accepted" ? "You're booked." : b.status === "quoted" ? "Your quote is ready." : cancelled ? "This was cancelled." : b.kind === "quote" || b.kind === "listing" ? "We got your request." : "Booking received."}
      </h1>
      <div className="mt-6 grid gap-5 rounded-3xl border border-line bg-white p-5 sm:grid-cols-[1fr_auto] sm:p-7">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2"><Badge tone={STATUS_TONE[b.status] ?? "muted"}>{statusWord(b.kind, b.status)}</Badge><span className="rounded-md bg-mist px-2 py-1 font-mono text-[13px] font-semibold tracking-wider">{b.code}</span></div>
          <p className="text-xl font-semibold">{b.kind === "route" && b.from_place ? `${b.from_place} → ${b.to_place}` : b.offer_title}</p>
          {b.kind === "route" && <p className="text-[14px] text-muted">{b.offer_title}{b.slot_ref ? ` · ${b.slot_ref}` : ""}</p>}
          {when && <p className="flex items-center gap-1.5 text-[15px]"><Clock className="size-4 text-brand" />{when}</p>}
          <p className="text-[14px] text-muted">
            {b.name}{!["quote", "listing", "plan", "campaign", "auction"].includes(b.kind) ? ` · ${b.qty} ${b.kind === "route" ? "seat" : b.kind === "room" ? "unit" : b.kind === "menu" ? "item" : "ticket"}${b.qty > 1 ? "s" : ""}` : ""}{b.tier ? ` · ${b.tier}` : ""}{b.seats ? ` · seat ${b.seats}` : ""}
          </p>
          {b.kind === "menu" && Array.isArray(b.details.items) && <ul className="rounded-xl bg-mist px-3 py-2 text-[14px]">{(b.details.items as { name: string; qty: number; price: number }[]).map((it, i) => <li key={i} className="flex justify-between gap-3"><span>{it.qty} × {it.name}</span><span>{formatINR(it.price * it.qty)}</span></li>)}</ul>}
          {b.kind === "menu" && b.details.mode ? <p className="text-[14px] capitalize text-muted">{String(b.details.mode)}{b.details.address ? ` to ${String(b.details.address)}` : ""}</p> : null}
          {b.kind === "plan" && b.date_to ? <p className="text-[14px] text-muted">{b.status === "confirmed" ? `Active until ${showDate(b.date_to)}` : "Starts once the business activates it"}</p> : null}
          {b.amount ? <p className="text-[15px]">{b.kind === "campaign" ? "Pledge" : b.kind === "auction" ? "Winning bid" : "Total"} <b>{formatINR(b.amount)}</b> <span className="text-muted">({b.kind === "campaign" ? "give as the organisers tell you" : "pay the business directly as they tell you"})</span></p> : null}
        </div>
        {(b.kind === "route" || b.kind === "event" || b.kind === "service" || b.kind === "room") && active && (
          <div className="grid justify-items-center gap-1">
            <div className="rounded-xl border border-line bg-white p-1.5" dangerouslySetInnerHTML={{ __html: qr }} aria-label={`QR code for ${b.code}`} />
            <p className="text-[11px] text-muted">Show this at the {b.kind === "room" ? "front desk" : b.kind === "route" ? "boarding point" : "entry"}</p>
          </div>
        )}
      </div>

      {b.slot_status === "cancelled" && <p role="alert" className="mt-4 flex gap-2 rounded-2xl border border-sale/30 bg-sale/5 p-4 text-[14px] text-sale"><AlertTriangle className="mt-0.5 size-4 shrink-0" />This departure or session was cancelled by the business. They will contact you about a refund or a new date.</p>}
      {b.slot_status === "delayed" && !cancelled && <p className="mt-4 flex gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-[14px] text-amber-800"><AlertTriangle className="mt-0.5 size-4 shrink-0" />Running late. Please check with {b.brand} for the new time.</p>}
      {b.status === "requested" && b.kind === "menu" && <p className="mt-4 flex gap-2 rounded-2xl bg-brand-50 p-4 text-[14px]"><Clock className="mt-0.5 size-4 shrink-0 text-brand" />Waiting for {b.brand} to accept your order. Keep this page: it updates when they do.</p>}
      {b.status === "requested" && (b.kind === "route" || b.kind === "event" || b.kind === "service" || b.kind === "room") && <p className="mt-4 flex gap-2 rounded-2xl bg-brand-50 p-4 text-[14px]"><Clock className="mt-0.5 size-4 shrink-0 text-brand" />Waiting for {b.brand} to confirm. Keep this page. It updates when they do. Your {b.kind === "route" ? "seats are" : "place is"} held meanwhile.</p>}
      {b.owner_note && <p className="mt-4 rounded-2xl border border-line bg-white p-4 text-[14px]"><b>Note from {b.brand}:</b> {b.owner_note}</p>}

      {pax.length > 0 && (
        <section className="mt-6"><h2 className="font-display text-lg font-bold">Passengers</h2>
          <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-white text-[14px]">{pax.map((p, i) => <li key={i} className="flex justify-between px-4 py-2.5"><span className="font-medium">{p.name}</span><span className="text-muted">{[p.age ? `${p.age} yrs` : "", p.gender].filter(Boolean).join(" · ")}</span></li>)}</ul></section>
      )}

      {b.status === "quoted" && b.quote_amount && (
        <section className="mt-6 rounded-3xl border-2 border-brand/30 bg-white p-5">
          <p className="text-[13px] font-semibold text-brand">Quote from {b.brand}</p>
          <p className="font-display text-3xl font-extrabold">{formatINR(b.quote_amount)}</p>
          {b.quote_note && <p className="mt-1 text-[14px]">{b.quote_note}</p>}
          {b.quote_until && <p className="mt-1 text-[13px] text-muted">Valid until {showDate(b.quote_until)}</p>}
          <CustomerActions code={b.code} mode="quote" />
        </section>
      )}
      {b.status === "accepted" && <p className="mt-4 flex gap-2 rounded-2xl bg-emerald-50 p-4 text-[14px] text-emerald-800"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />You accepted. {b.brand} will contact you to complete the order.</p>}

      {offer?.data.policies && <section className="mt-6 rounded-2xl bg-mist p-4 text-[14px]"><p className="font-semibold">Policies</p><p className="mt-1 whitespace-pre-line text-muted">{offer.data.policies}</p></section>}

      {["requested", "confirmed"].includes(b.status) && !["quote", "listing", "auction", "campaign"].includes(b.kind) && (
        <details className="mt-6 rounded-2xl border border-line bg-white p-4"><summary className="cursor-pointer text-[14px] font-semibold">Need to cancel?</summary><CustomerActions code={b.code} mode="cancel" /></details>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3 text-[13px]">
        {b.store_slug && <Link href={`/store/${b.store_slug}`} className="font-semibold text-brand">← Back to {b.brand}</Link>}
        <span className="inline-flex items-center gap-1 text-muted"><Printer className="size-3.5" /> Use your browser&apos;s Print to save this as a PDF.</span>
      </div>
    </div>
  );
}
