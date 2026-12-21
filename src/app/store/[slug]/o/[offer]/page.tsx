import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BedDouble, Clock, MapPin, ShieldCheck, Users } from "lucide-react";
import { loadStore } from "@/features/storefront/load";
import { getStoreBySlug } from "@/features/storefront/queries";
import { StoreFrame } from "@/features/storefront/components/StoreFrame";
import { buildMetadata } from "@/features/seo/metadata";
import { storeAddress } from "@/lib/storeHost";
import { daySlots, fromPrice, getOfferBySlug, listSlots, stayQuote } from "@/features/models/server";
import { isDate, istToday, addDays, showDate, showWhen, hhmm, minutes } from "@/features/models/calc";
import { MODELS, PERIODS } from "@/features/models/models";
import { auctionView, campaignStats } from "@/features/models/more";
import { BidBox, Donate, MenuOrder, PlanJoin } from "@/features/models/components/OfferExtras";
import { OfferBooking, type SlotLite } from "@/features/models/components/OfferBooking";
import { kindIcon } from "@/features/models/components/OffersSection";
import { JsonLd, breadcrumbLd } from "@/features/seo/jsonld";
import { OfferJsonLd, offerLd } from "@/features/models/seo";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type Params = { params: Promise<{ slug: string; offer: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, offer: os } = await params;
  const store = await getStoreBySlug(slug);
  if (!store || store.isSample) return { robots: { index: false } };
  const o = await getOfferBySlug(store.ownerId, os);
  if (!o || o.status !== "live") return { robots: { index: false } };
  const place = o.kind === "route" ? `${o.from_place} to ${o.to_place}` : o.city ?? "";
  return buildMetadata({
    title: `${o.title}${place && o.kind !== "route" ? ` in ${place}` : ""} · ${store.business.name}`,
    description: o.summary || o.description?.slice(0, 160) || `${o.title} from ${store.business.name}. Check dates and book online.`,
    path: `${storeAddress(slug)}/o/${o.slug}`.replace(/^https?:\/\/[^/]+/, "") || `/store/${slug}/o/${o.slug}`, image: o.image ?? undefined, absoluteTitle: true,
  });
}

export default async function OfferPage({ params, searchParams }: Params) {
  const { slug, offer: os } = await params;
  const sp = await searchParams;
  const { store, isOwner, templates } = await loadStore(slug);
  if (store.isSample) notFound();
  const offer = await getOfferBySlug(store.ownerId, os);
  if (!offer || (offer.status !== "live" && !isOwner)) notFound();
  const t = store.theme;
  const m = MODELS.find((x) => x.kind === offer.kind)!;
  const Icon = kindIcon(offer.kind, offer.data.mode);
  const d = offer.data;
  const base = `/store/${slug}/o/${offer.slug}`;
  const price = await fromPrice(offer);
  const slotsAll = offer.kind === "route" || offer.kind === "event" ? await listSlots(offer.id, { upcoming: true, limit: 60 }) : [];
  const slots: SlotLite[] = slotsAll.map((s) => ({ id: s.id, starts_at: s.starts_at, ref: s.ref, status: s.status, delay_min: s.delay_min, left: Math.max(0, s.capacity - s.booked), fares: s.fares, note: s.note }));

  const camp = offer.kind === "campaign" ? await campaignStats(offer) : null;
  const auc = offer.kind === "auction" ? await auctionView(offer) : null;
  const per = PERIODS[d.period ?? "month"];
  // Stay: dates are chosen with a plain GET form so availability and price are checked on the server.
  const today = istToday();
  const from = isDate(sp.from) ? sp.from : "", to = isDate(sp.to) ? sp.to : "";
  const sqty = Math.max(1, Math.min(10, Number(sp.qty) || 1)), guests = Math.max(1, Number(sp.guests) || 2);
  const stayQ = offer.kind === "room" && from && to ? await stayQuote(offer, from, to, sqty) : null;
  // Service: date chips, then time chips.
  const date = isDate(sp.date) && sp.date >= today ? sp.date : "";
  const times = offer.kind === "service" && date ? (await daySlots(offer, date)).filter((x) => x.left > 0) : [];
  const time = times.some((x) => x.time === sp.time) ? (sp.time as string) : "";
  const field = cn("h-12 w-full border border-[var(--s-line)] bg-[var(--s-bg)] px-4 text-[15px] outline-none focus:border-[var(--s-accent)]", t.card);
  const btn = cn("inline-flex h-12 items-center justify-center gap-2 bg-[var(--s-accent)] px-6 text-[15px] font-semibold text-[var(--s-on-accent)]", t.pill);

  return (
    <StoreFrame store={store} isOwner={isOwner} templates={templates}>
      <OfferJsonLd data={offerLd(offer, store.business.name, base, slotsAll, price)} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: store.business.name, path: `/store/${slug}` }, { name: offer.title, path: base }])} />
      <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <Link href={`/store/${slug}`} className="inline-flex items-center gap-2 text-[13px] text-[var(--s-muted)] hover:text-[var(--s-ink)]"><ArrowLeft className="size-4" /> Back to {store.business.name}</Link>
        {offer.status !== "live" && <p className="mt-4 border border-amber-300 bg-amber-50 px-4 py-2 text-[13px] text-amber-800">Hidden from your visitors while paused. Only you can see this page.</p>}
        <div className="mt-6 grid gap-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <div className={cn("aspect-[16/10] overflow-hidden bg-[var(--s-soft)]", t.card)}>
              {offer.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={offer.image} alt={offer.title} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[var(--s-accent)]"><Icon className="size-16" /></div>}
            </div>
            <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--s-accent)]">{m.label}</p>
            <h1 className={cn("mt-2 text-4xl leading-[1.04] sm:text-5xl", t.headingClass)}>{offer.kind === "route" ? `${offer.from_place} to ${offer.to_place}` : offer.title}</h1>
            {offer.kind === "route" && <p className="mt-1 text-[16px] text-[var(--s-muted)]">{offer.title}{d.carrier ? ` · ${d.carrier}` : ""}</p>}
            {offer.summary && <p className="mt-3 text-[17px] text-[var(--s-muted)]">{offer.summary}</p>}
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-[var(--s-muted)]">
              {offer.city && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{offer.city}</span>}
              {offer.kind === "service" && offer.duration_min && <span className="inline-flex items-center gap-1.5"><Clock className="size-4" />{offer.duration_min} min</span>}
              {offer.kind === "room" && <span className="inline-flex items-center gap-1.5"><Users className="size-4" />Up to {d.max_guests ?? 2} guests</span>}
              {offer.kind === "room" && <span className="inline-flex items-center gap-1.5"><BedDouble className="size-4" />Check-in {d.checkin ?? "14:00"} · check-out {d.checkout ?? "11:00"}</span>}
              {price && offer.kind !== "auction" && offer.kind !== "campaign" ? <span className="font-semibold text-[var(--s-ink)]">{offer.kind === "room" ? `${formatINR(price)} / night` : offer.kind === "plan" ? `${formatINR(price)} ${per.per}` : `From ${formatINR(price)}${offer.unit ? ` ${offer.unit}` : ""}`}</span> : null}
            </div>
            {offer.description && <div className="mt-6 whitespace-pre-line text-[15.5px] leading-relaxed">{offer.description}</div>}
            {(d.amenities?.length ?? 0) > 0 && <ul className="mt-5 flex flex-wrap gap-2">{d.amenities!.map((a) => <li key={a} className={cn("border border-[var(--s-line)] px-3 py-1 text-[13px]", t.pill)}>{a}</li>)}</ul>}
            {offer.kind === "plan" && (d.benefits?.length ?? 0) > 0 && <ul className="mt-5 grid gap-2 sm:grid-cols-2">{d.benefits!.map((b) => <li key={b} className="flex gap-2 text-[15px]"><span className="text-[var(--s-accent)]">✓</span>{b}</li>)}</ul>}
            {camp && (
              <div className={cn("mt-6 border border-[var(--s-line)] bg-[var(--s-soft)] p-5", t.card)}>
                <p className="text-3xl font-bold">{formatINR(camp.pledged)} <span className="text-[15px] font-normal text-[var(--s-muted)]">pledged{camp.goal ? ` of ${formatINR(camp.goal)}` : ""}</span></p>
                {camp.goal > 0 && <div className="mt-3 h-2.5 w-full overflow-hidden bg-[var(--s-line)]"><div className="h-full bg-[var(--s-accent)]" style={{ width: `${Math.min(100, Math.round((camp.pledged / camp.goal) * 100))}%` }} /></div>}
                <p className="mt-2 text-[13px] text-[var(--s-muted)]">{camp.supporters} supporter{camp.supporters === 1 ? "" : "s"}{camp.received ? ` · ${formatINR(camp.received)} received by the organisers` : ""}{camp.daysLeft != null ? ` · ${camp.daysLeft} day${camp.daysLeft === 1 ? "" : "s"} left` : camp.ended ? " · ended" : ""}</p>
                {camp.recent.length > 0 && <ul className="mt-4 space-y-2 border-t border-[var(--s-line)] pt-3 text-[14px]">{camp.recent.map((r, i) => <li key={i}><b>{r.name}</b> gave {formatINR(r.amount)}{r.message ? <span className="text-[var(--s-muted)]"> · “{r.message}”</span> : null}</li>)}</ul>}
              </div>
            )}
            {auc && (
              <div className={cn("mt-6 border border-[var(--s-line)] bg-[var(--s-soft)] p-5", t.card)}>
                {auc.sealed || d.tender ? <p className="text-[17px] font-semibold">Sealed tender · {auc.count} bid{auc.count === 1 ? "" : "s"} so far</p> : <p className="text-3xl font-bold">{auc.top != null ? formatINR(auc.top) : price ? formatINR(price) : "-"} <span className="text-[15px] font-normal text-[var(--s-muted)]">{auc.top != null ? `top bid · ${auc.count} bid${auc.count === 1 ? "" : "s"}` : "starting bid"}</span></p>}
                {auc.endsAt && <p className="mt-1 text-[14px] text-[var(--s-muted)]">{auc.ended ? "Closed" : "Closes"} {showWhen(auc.endsAt.replace("T", " "))} (India time)</p>}
                {auc.recent.length > 0 && <ul className="mt-3 space-y-1 border-t border-[var(--s-line)] pt-3 text-[14px]">{auc.recent.map((r, i) => <li key={i} className="flex justify-between"><span className="text-[var(--s-muted)]">{r.who}</span><b>{formatINR(r.amount)}</b></li>)}</ul>}
                {d.winner_code && <p className="mt-3 text-[14px] font-semibold text-emerald-700">Awarded.</p>}
              </div>
            )}
            {d.policies && <div className={cn("mt-6 border border-[var(--s-line)] bg-[var(--s-soft)] p-4 text-[14px]", t.card)}><p className="mb-1 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-[var(--s-accent)]" />Good to know</p><p className="whitespace-pre-line text-[var(--s-muted)]">{d.policies}</p></div>}
          </div>

          <div id="book" className="lg:sticky lg:top-24 lg:self-start">
            <h2 className={cn("mb-3 text-2xl", t.headingClass)}>{offer.kind === "route" ? "Book your seats" : offer.kind === "menu" ? "Build your order" : offer.kind === "plan" ? "Join this plan" : offer.kind === "auction" ? (d.tender ? "Submit your bid" : "Place a bid") : offer.kind === "campaign" ? "Make a pledge" : offer.kind === "quote" ? "Get a quote" : offer.kind === "listing" ? "Ask about this" : offer.kind === "room" ? "Check availability" : offer.kind === "service" ? "Pick a time" : "Get tickets"}</h2>

            {offer.kind === "room" && (
              <form method="get" action={`${base}#book`} className={cn("mb-4 grid gap-3 border border-[var(--s-line)] bg-[var(--s-soft)] p-5 sm:grid-cols-2", t.card)}>
                <label className="text-[12.5px] font-semibold text-[var(--s-muted)]">Check-in<input name="from" type="date" min={today} defaultValue={from} required className={field} /></label>
                <label className="text-[12.5px] font-semibold text-[var(--s-muted)]">Check-out<input name="to" type="date" min={addDays(from || today, 1)} defaultValue={to} required className={field} /></label>
                <label className="text-[12.5px] font-semibold text-[var(--s-muted)]">Rooms / units<input name="qty" type="number" min={1} max={10} defaultValue={sqty} className={field} /></label>
                <label className="text-[12.5px] font-semibold text-[var(--s-muted)]">Guests<input name="guests" type="number" min={1} defaultValue={guests} className={field} /></label>
                <button className={cn(btn, "sm:col-span-2")}>Check availability and price</button>
                {stayQ && !stayQ.ok && <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[14px] text-red-700 sm:col-span-2">{stayQ.reason}</p>}
                {stayQ?.ok && <p className="text-[14px] font-semibold text-emerald-700 sm:col-span-2">Available: {stayQ.nights} night{stayQ.nights > 1 ? "s" : ""} for {formatINR(stayQ.total)}{stayQ.perNight.some((n) => n.price !== stayQ.perNight[0]!.price) ? " (peak nights cost more)" : ""}. {d.deposit_pct ? `Advance to hold: ${d.deposit_pct}%.` : ""}</p>}
              </form>
            )}

            {offer.kind === "service" && (
              <div className={cn("mb-4 grid gap-3 border border-[var(--s-line)] bg-[var(--s-soft)] p-5", t.card)}>
                <form method="get" action={`${base}#book`} className="flex gap-2">
                  <input name="date" type="date" min={today} defaultValue={date} required className={field} />
                  <button className={btn}>Show times</button>
                </form>
                {date && (times.length ? (
                  <div className="flex flex-wrap gap-2">
                    {times.map((x) => (
                      <Link key={x.time} href={`${base}?date=${date}&time=${x.time}#book`} scroll={false} className={cn("border px-4 py-2 text-[14px] font-semibold", x.time === time ? "border-[var(--s-accent)] bg-[var(--s-accent)] text-[var(--s-on-accent)]" : "border-[var(--s-line)] bg-[var(--s-bg)]", t.pill)}>{x.time}{offer.capacity > 1 ? <span className="ml-1 font-normal opacity-70">({x.left} left)</span> : null}</Link>
                    ))}
                  </div>
                ) : <p className="text-[14px] text-[var(--s-muted)]">No free times on {showDate(date)} (closed or fully booked). Try another day.</p>)}
                {time && <p className="text-[14px] font-semibold text-emerald-700">{showDate(date)} at {time}{offer.duration_min ? ` (${offer.duration_min} min, ends ${hhmm(minutes(time) + offer.duration_min)})` : ""}</p>}
              </div>
            )}

            {offer.kind === "menu" ? (
              <MenuOrder offerId={offer.id} items={d.items ?? []} serve={d.serve?.length ? d.serve : ["pickup"]} minOrder={d.min_order} prepMin={d.prep_min} note={d.delivery_note} cta={m.cta} card={t.card} pill={t.pill} />
            ) : offer.kind === "plan" ? (
              <PlanJoin offerId={offer.id} today={today} price={Number(offer.price_from ?? 0)} setup={d.setup_fee} per={per.per} trial={d.trial_days} cta={m.cta} card={t.card} pill={t.pill} />
            ) : offer.kind === "campaign" ? (
              <Donate offerId={offer.id} amounts={d.amounts ?? [500, 1000, 2500, 5000]} allowAny={!!d.allow_any} ended={!!camp?.ended} cta={m.cta} card={t.card} pill={t.pill} />
            ) : offer.kind === "auction" ? (
              <BidBox offerId={offer.id} minNext={auc?.minNext ?? 0} tender={!!d.tender} ended={!!auc?.ended} card={t.card} pill={t.pill} />
            ) : (
            <OfferBooking
              key={`${from}${to}${date}${time}`}
              offerId={offer.id} kind={offer.kind} cta={m.cta} card={t.card} pill={t.pill} slots={slots}
              stay={stayQ?.ok ? { from, to, qty: sqty, guests, total: stayQ.total, nights: stayQ.nights } : undefined}
              service={time ? { date, time, qty: 1 } : undefined}
            />
            )}
            <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[var(--s-muted)]"><ArrowRight className="size-3" /> Booked through Sky Brand. Your details go only to {store.business.name}.</p>
          </div>
        </div>
      </div>
    </StoreFrame>
  );
}
