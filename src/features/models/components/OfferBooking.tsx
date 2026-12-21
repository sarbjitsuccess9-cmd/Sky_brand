"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { createBookingAction } from "../actions";
import { showWhen } from "../calc";
import type { OfferKind } from "../models";

export type SlotLite = { id: number; starts_at: string; ref: string | null; status: string; delay_min: number; note: string | null; left: number; fares: Record<string, number> };
type Props = {
  offerId: number; kind: OfferKind; cta: string; card: string; pill: string;
  slots?: SlotLite[];
  /** stay: dates already chosen on the page (server-checked) */ stay?: { from: string; to: string; qty: number; guests: number; total: number; nights: number };
  /** service: slot already chosen */ service?: { date: string; time: string; qty: number };
  hasPrice?: boolean;
};

/** The booking form that replaces "Add to cart": its fields depend on what is being booked. */
export function OfferBooking({ offerId, kind, cta, card, pill, slots = [], stay, service }: Props) {
  const [state, action, pending] = useActionState(createBookingAction, undefined);
  const open = slots.filter((s) => s.status !== "closed" && s.status !== "cancelled");
  const [slotId, setSlotId] = useState<number | null>(open.find((s) => s.left > 0)?.id ?? null);
  const slot = open.find((s) => s.id === slotId) ?? null;
  const tiers = slot ? Object.keys(slot.fares) : [];
  const [tier, setTier] = useState<string>("");
  const activeTier = tiers.includes(tier) ? tier : tiers[0] ?? "";
  const [qty, setQty] = useState(1);
  const maxQty = Math.max(1, Math.min(kind === "route" ? 9 : 20, slot?.left ?? 1));
  const q = Math.min(qty, maxQty);
  const fare = slot?.fares[activeTier] ?? 0;
  const field = cn("h-12 w-full border border-[var(--s-line)] bg-[var(--s-bg)] px-4 text-[15px] outline-none transition focus:border-[var(--s-accent)]", card === "rounded-none" ? "" : "rounded-lg");
  const area = cn("w-full border border-[var(--s-line)] bg-[var(--s-bg)] px-4 py-3 text-[15px] outline-none transition focus:border-[var(--s-accent)]", card === "rounded-none" ? "" : "rounded-lg");
  const label = "mb-1 block text-[12.5px] font-semibold text-[var(--s-muted)]";
  const needsSlot = kind === "route" || kind === "event";

  return (
    <form action={action} className={cn("grid gap-4 border border-[var(--s-line)] bg-[var(--s-soft)] p-5 sm:p-6", card)}>
      <input type="hidden" name="offer_id" value={offerId} />
      {/* honeypot: people never see this, bots fill it */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      {needsSlot && (
        <div>
          <p className={label}>{kind === "route" ? "Pick a departure" : "Pick a date and time"}</p>
          {open.length === 0 ? <p className="text-[14px] text-[var(--s-muted)]">No dates are open for booking yet. Check back soon or send your number below.</p> : (
            <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
              {open.map((s) => (
                <label key={s.id} className={cn("flex cursor-pointer items-center justify-between gap-3 border border-[var(--s-line)] bg-[var(--s-bg)] px-4 py-3 text-[14px] has-[:checked]:border-[var(--s-accent)] has-[:checked]:ring-1 has-[:checked]:ring-[var(--s-accent)]", s.left <= 0 && "cursor-not-allowed opacity-50", pill === "rounded-none" ? "" : "rounded-lg")}>
                  <span className="flex items-center gap-3">
                    <input type="radio" name="slot_id" value={s.id} checked={slotId === s.id} disabled={s.left <= 0} onChange={() => setSlotId(s.id)} className="accent-[var(--s-accent)]" />
                    <span><b>{showWhen(s.starts_at)}</b>{s.ref ? <span className="ml-2 text-[var(--s-muted)]">{s.ref}</span> : null}
                      {s.status === "delayed" && <span className="ml-2 font-semibold text-amber-600">Delayed {s.delay_min} min</span>}</span>
                  </span>
                  <span className="text-right text-[12.5px] text-[var(--s-muted)]">{s.left <= 0 ? "Sold out" : s.left <= 5 ? `Only ${s.left} left` : `from ${formatINR(Math.min(...Object.values(s.fares)))}`}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {needsSlot && slot && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="tier">{kind === "route" ? "Class / fare type" : "Ticket type"}</label>
            <select id="tier" name="tier" value={activeTier} onChange={(e) => setTier(e.target.value)} className={field}>
              {tiers.map((t) => <option key={t} value={t}>{t} · {formatINR(slot.fares[t]!)}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="qty">{kind === "route" ? "Passengers" : "How many"}</label>
            <select id="qty" name="qty" value={q} onChange={(e) => setQty(Number(e.target.value))} className={field}>
              {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      )}

      {kind === "route" && slot && (
        <div className="grid gap-3">
          <p className={label}>Who is travelling</p>
          {Array.from({ length: q }, (_, i) => (
            <div key={`${slot.id}-${i}`} className="grid gap-2 sm:grid-cols-[1fr_5.5rem_8rem]">
              <input name={`pax_name_${i}`} required minLength={2} maxLength={80} placeholder={`Passenger ${i + 1} name (as on ID)`} aria-label={`Passenger ${i + 1} name`} className={field} />
              <input name={`pax_age_${i}`} type="number" min={0} max={119} placeholder="Age" aria-label={`Passenger ${i + 1} age`} className={field} />
              <select name={`pax_gender_${i}`} aria-label={`Passenger ${i + 1} gender`} className={field} defaultValue=""><option value="">Gender</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select>
            </div>
          ))}
          <input name="baggage" maxLength={60} placeholder="Baggage or special needs (optional)" className={field} />
        </div>
      )}

      {kind === "room" && stay && (
        <>
          <input type="hidden" name="from" value={stay.from} /><input type="hidden" name="to" value={stay.to} />
          <input type="hidden" name="qty" value={stay.qty} /><input type="hidden" name="guests" value={stay.guests} />
        </>
      )}
      {kind === "service" && service && (
        <>
          <input type="hidden" name="date" value={service.date} /><input type="hidden" name="time" value={service.time} /><input type="hidden" name="qty" value={service.qty} />
        </>
      )}

      {kind === "quote" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={label} htmlFor="qq">Quantity</label><input id="qq" name="qty" type="number" min={1} defaultValue={1} className={field} /></div>
          <div><label className={label} htmlFor="nb">Needed by</label><input id="nb" name="needed_by" type="date" className={field} /></div>
          <div><label className={label} htmlFor="pk">Pick-up / from</label><input id="pk" name="pickup" maxLength={120} className={field} /></div>
          <div><label className={label} htmlFor="dr">Deliver to</label><input id="dr" name="drop" maxLength={120} className={field} /></div>
          <div><label className={label} htmlFor="wt">Weight (if relevant)</label><input id="wt" name="weight" maxLength={60} placeholder="e.g. 450 kg" className={field} /></div>
          <div><label className={label} htmlFor="dm">Size</label><input id="dm" name="dimensions" maxLength={60} placeholder="e.g. 4 pallets, 120×100×140 cm" className={field} /></div>
        </div>
      )}
      {kind === "listing" && (
        <div><label className={label} htmlFor="vd">Preferred date to visit (optional)</label><input id="vd" name="visit_date" type="date" className={field} /></div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={label} htmlFor="bn">Your name</label><input id="bn" name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></div>
        <div><label className={label} htmlFor="bp">Phone / WhatsApp</label><input id="bp" name="phone" required inputMode="tel" autoComplete="tel" maxLength={24} className={field} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="be">Email (optional)</label><input id="be" name="email" type="email" maxLength={160} autoComplete="email" className={field} /></div>
      </div>
      {(kind === "quote" || kind === "listing" || kind === "room" || kind === "service") && (
        <div><label className={label} htmlFor="bm">{kind === "quote" ? "Describe what you need" : "Message (optional)"}</label>
          <textarea id="bm" name="message" rows={kind === "quote" ? 4 : 3} maxLength={1000} required={kind === "quote"} className={area} placeholder={kind === "quote" ? "Items, materials, quantity, delivery place and date…" : kind === "listing" ? "What would you like to know?" : ""} /></div>
      )}

      {needsSlot && slot && fare > 0 && (
        <div className="flex items-baseline justify-between border-t border-[var(--s-line)] pt-3">
          <span className="text-[13px] text-[var(--s-muted)]">{q} × {formatINR(fare)}</span>
          <span className="text-2xl font-bold">{formatINR(fare * q)}</span>
        </div>
      )}
      {kind === "room" && stay && (
        <div className="flex items-baseline justify-between border-t border-[var(--s-line)] pt-3">
          <span className="text-[13px] text-[var(--s-muted)]">{stay.nights} night{stay.nights > 1 ? "s" : ""} · {stay.qty} unit{stay.qty > 1 ? "s" : ""}</span>
          <span className="text-2xl font-bold">{formatINR(stay.total)}</span>
        </div>
      )}

      {state?.ok === false && <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[14px] text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending || (needsSlot && !slot) || (kind === "room" && !stay) || (kind === "service" && !service)}
        className={cn("inline-flex h-12 items-center justify-center gap-2 bg-[var(--s-accent)] px-6 text-[15px] font-semibold text-[var(--s-on-accent)] disabled:opacity-50", pill)}>
        {pending && <Loader2 className="size-4 animate-spin" />} {cta}
      </button>
      <p className="text-[12px] text-[var(--s-muted)]">{kind === "quote" || kind === "listing" ? "No payment now. The business replies to your number." : "No payment is taken here. You get a booking code, and the business confirms and tells you how to pay."}</p>
    </form>
  );
}
