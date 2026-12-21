import Link from "next/link";
import { Plus } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { Badge } from "@/components/ui/Bits";
import { fromPrice, getModels, listOffers } from "@/features/models/server";
import { MODELS, MODEL_BY_KEY } from "@/features/models/models";
import { ModelPicker } from "@/features/models/components/BookingControls";
import { formatINR } from "@/lib/format";

export const metadata = { title: "Offers & fares" };

export default async function OffersPage() {
  const { me } = await getEngine();
  const [{ models, primary }, offers] = await Promise.all([getModels(me.id), listOffers(me.id)]);
  const kinds = MODELS.filter((m) => m.kind && models.includes(m.key));
  const prices = await Promise.all(offers.map((o) => fromPrice(o)));
  return (
    <>
      <PageHeader eyebrow="Build" title="Offers & fares"
        description="Routes, rooms, services, events, quote lines and listings. Customers book these instead of adding to a cart."
        actions={kinds.map((m) => (
          <Link key={m.key} href={`/engine/offers/new?kind=${m.kind}`} className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-[13px] font-semibold text-white"><Plus className="size-4" />{m.addLabel}</Link>
        ))} />
      {offers.length === 0 ? (
        <div className="mb-6 rounded-3xl border border-dashed border-line bg-white p-10 text-center">
          <p className="font-semibold">{kinds.length ? "Nothing listed yet" : "Choose how you sell first"}</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">{kinds.length ? `Use “${kinds[0]!.addLabel}” above. Then add dates, fares or hours so people can book.` : "Pick Travel, Hotels, Appointments, Events, Quotes or Listings below."}</p>
        </div>
      ) : (
        <ul className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {offers.map((o, i) => (
            <li key={o.id}>
              <Link href={`/engine/offers/${o.id}`} className="flex h-full gap-3 rounded-2xl border border-line bg-white p-3 transition hover:border-brand">
                <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-mist">{/* eslint-disable-next-line @next/next/no-img-element */}{o.image && <img src={o.image} alt="" className="size-full object-cover" />}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">{MODEL_BY_KEY[MODELS.find((m) => m.kind === o.kind)!.key].label}</p>
                  <p className="truncate text-[15px] font-semibold">{o.title}</p>
                  <p className="truncate text-[12.5px] text-muted">{o.kind === "route" ? `${o.from_place} → ${o.to_place}` : o.city ?? o.summary ?? ""}</p>
                  <p className="mt-1 flex items-center gap-2 text-[13px]">
                    {prices[i] ? <b>{o.kind === "quote" ? "From " : ""}{formatINR(prices[i]!)}</b> : <span className="text-muted">{o.kind === "route" || o.kind === "event" ? "No dates yet" : o.kind === "quote" ? "Price on request" : "No price"}</span>}
                    {o.status === "paused" && <Badge tone="muted">Hidden</Badge>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Panel title="How you sell" description="Tick everything that applies. Your Engine and your store page change to fit.">
        <ModelPicker models={models} primary={primary} />
      </Panel>
    </>
  );
}
