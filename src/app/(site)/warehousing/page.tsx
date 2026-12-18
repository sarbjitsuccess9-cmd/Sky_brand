import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { Clock, ExternalLink, Mail, MapPin, PackageCheck, Phone, ShieldCheck, Truck, Warehouse } from "lucide-react";
import { getSession } from "@/lib/session";
import { formatINR } from "@/lib/format";
import { listStores } from "@/features/supply/queries";
import { mapsUrl } from "@/features/supply/maps";
import { currentMe } from "@/features/supply/me";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";

export const metadata = buildMetadata({
  title: "Warehousing for sellers: store, pick, pack and ship",
  description: "Store your stock at a Sky Brand warehouse near you. Racked storage, pick-pack-dispatch, daily courier pickup and inventory reports for growing sellers.",
  path: "/warehousing", kicker: "Warehousing",
});

export default async function WarehousingPage() {
  const session = await getSession();
  const memberRole = session && ["entrepreneur", "vendor", "retailer"].includes(session.role) ? session.role : null;
  const me = memberRole ? await currentMe() : null;
  const stores = await listStores(me);
  const bookHref = memberRole === "entrepreneur" ? "/engine/supply?tab=warehouse" : memberRole ? "/seller/supply?tab=warehouse" : "/login?as=business&next=/engine/supply%3Ftab%3Dwarehouse";

  return (
    <div className="pb-16">
      <section className="relative isolate overflow-hidden bg-night text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stores[0]?.image ?? "/media/business/biz-import-export.jpg"} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-30" />
        <div className="wrap py-14 lg:py-20">
          <p className="eyebrow text-glow">Sky Brand warehousing</p>
          <h1 className="mt-2 max-w-2xl font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-[52px]">
            Your stock, <span className="font-serif font-normal italic text-gradient">closer to your customer.</span>
          </h1>
          <p className="mt-4 max-w-xl text-[16px] text-white/70">Store goods at a Sky warehouse near you. We receive, check, store, pick, pack and hand over to the courier — you just sell.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={bookHref} className="inline-flex h-12 items-center rounded-full bg-brand px-7 text-[15px] font-semibold shadow-glow transition hover:bg-brand-600 active:scale-95">Book warehouse space</Link>
            <CallbackButton topic="warehouse" label="Talk to the warehouse team" className="h-12 border-white/25 bg-white/10 text-white hover:border-white" />
          </div>
        </div>
      </section>

      <div className="wrap mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [PackageCheck, "Inward quality check", "Every carton counted and checked on arrival."],
          [Warehouse, "Racked & floor storage", "Pay per sq ft, per month. Scale up or down."],
          [Truck, "Pick, pack & dispatch", "Orders leave the same day with daily courier pickup."],
          [ShieldCheck, "Reports you can trust", "Stock counts and movement reports every month."],
        ].map(([Icon, title, body]) => {
          const I = Icon as typeof Truck;
          return (
            <div key={title as string} className="rounded-2xl border border-line bg-white p-5">
              <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand"><I className="size-5" /></span>
              <p className="mt-3 font-display text-[15px] font-bold">{title as string}</p>
              <p className="mt-1 text-[13px] text-muted">{body as string}</p>
            </div>
          );
        })}
      </div>

      <section className="wrap mt-10">
        <h2 className="font-display text-2xl font-extrabold tracking-tight">Our warehouses</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {stores.map((s) => (
            <article key={s.id} className="overflow-hidden rounded-3xl border border-line bg-white">
              {s.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.image} alt="" className="h-48 w-full object-cover" />
              )}
              <div className="space-y-3 p-5">
                {s.nearby && <span className="rounded-full bg-ok/10 px-2.5 py-0.5 text-[11px] font-bold text-ok">Warehousing available near you</span>}
                <h3 className="font-display text-xl font-bold">{s.name}</h3>
                <p className="flex gap-1.5 text-[14px] text-muted"><MapPin className="mt-0.5 size-4 shrink-0" /> {s.address_line}, {s.city}, {s.state} {s.pincode}</p>
                {s.hours && <p className="flex items-center gap-1.5 text-[13.5px] text-muted"><Clock className="size-4" /> {s.hours}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {s.services.map((x) => (
                    <span key={x} className="rounded-full bg-mist px-2.5 py-1 text-[12px]">{x}</span>
                  ))}
                </div>
                <p className="text-[13.5px]">
                  {s.capacity_sqft && <><b>{s.capacity_sqft.toLocaleString("en-IN")}</b> sq ft · </>}
                  {s.rate_per_sqft && <>from <b>{formatINR(s.rate_per_sqft)}</b> / sq ft / month</>}
                </p>
                <ul className="space-y-1.5 border-t border-line pt-3 text-[13.5px]">
                  {s.contacts.map((c) => (
                    <li key={c.role} className="flex flex-wrap items-center gap-x-3">
                      <span className="font-semibold">{c.name}</span>
                      <span className="text-muted">{c.role}</span>
                      {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 text-brand"><Phone className="size-3.5" /> {c.phone}</a>}
                      {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-brand"><Mail className="size-3.5" /> {c.email}</a>}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href={bookHref} className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[13.5px] font-semibold text-white transition hover:bg-brand">Book space</Link>
                  <a href={mapsUrl(s)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13.5px] font-semibold transition hover:border-ink">
                    <ExternalLink className="size-4" /> Open in Maps
                  </a>
                </div>
              </div>
            </article>
          ))}
          {stores.length === 0 && <p className="text-muted">Warehouses are opening soon.</p>}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3 rounded-3xl bg-night p-6 text-white">
          <p className="flex-1 font-display text-lg font-bold">Not near a Sky warehouse? Tell us your city — more sites are on the way.</p>
          <LiveChatButton topic="warehouse" label="Live chat" />
        </div>
      </section>
    </div>
  );
}
