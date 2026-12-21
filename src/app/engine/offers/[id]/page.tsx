import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { getOffer, listSlots } from "@/features/models/server";
import { KIND_MODEL, MODEL_BY_KEY, type OfferKind } from "@/features/models/models";
import { OfferForm } from "@/features/models/components/OfferForm";
import { AddSlots, SlotRows } from "@/features/models/components/SlotManager";
import { AuctionPanel, CampaignPanel } from "@/features/models/components/ExtraPanels";
import { DeleteOffer } from "@/features/models/components/BookingControls";

export const metadata = { title: "Edit offer" };

export default async function OfferPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string }> }) {
  const { me, site } = await getEngine();
  const { id } = await params;
  const { kind } = await searchParams;
  if (id === "new") {
    const k = (kind && kind in KIND_MODEL ? kind : "route") as OfferKind;
    const m = MODEL_BY_KEY[KIND_MODEL[k]];
    return (
      <>
        <PageHeader eyebrow="Build" title={m.addLabel} description="Fill the basics and save. Your store page picks it up straight away." actions={<Link href="/engine/offers" className="text-[13px] font-semibold text-brand">← All offers</Link>} />
        <Panel><OfferForm kind={k} /></Panel>
      </>
    );
  }
  const offer = await getOffer(me.id, Number(id) || 0);
  if (!offer) notFound();
  const m = MODEL_BY_KEY[KIND_MODEL[offer.kind]];
  const slots = m.hasSlots ? await listSlots(offer.id, { limit: 300 }) : [];
  const now = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  const upcoming = slots.filter((s) => s.starts_at >= now);
  return (
    <>
      <PageHeader eyebrow={m.label} title={offer.title}
        actions={<>
          {site?.is_published ? <a href={`/store/${site.subdomain}/o/${offer.slug}`} target="_blank" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand">View on my store <ExternalLink className="size-3.5" /></a> : null}
          <Link href="/engine/offers" className="text-[13px] font-semibold text-muted">← All offers</Link>
        </>} />
      <div className="space-y-6">
        <Panel title="Details"><OfferForm kind={offer.kind} offer={offer} /></Panel>
        {offer.kind === "auction" && <Panel title="Bids" description="Bidders' phone numbers are visible only to you."><AuctionPanel offer={offer} uid={me.id} /></Panel>}
        {offer.kind === "campaign" && <Panel title="Progress"><CampaignPanel offer={offer} /></Panel>}
        {m.hasSlots && (
          <>
            <Panel title={offer.kind === "route" ? "Add departures" : "Add sessions"} description="Pick a date range, the days it runs, the times and a price for each type. We create one per day and time."><AddSlots offer={offer} /></Panel>
            <Panel title={`Upcoming (${upcoming.length})`} description={offer.kind === "route" ? "Mark delays, stop sales, cancel (customers see it on their booking page) or open the passenger manifest." : "Sessions people can book."}>
              <SlotRows offer={offer} slots={upcoming} />
            </Panel>
          </>
        )}
        <div className="flex justify-end"><DeleteOffer id={offer.id} /></div>
      </div>
    </>
  );
}
