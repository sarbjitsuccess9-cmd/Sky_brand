"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Leaf, Loader2, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { createBookingAction, placeBidAction } from "../actions";
import type { MenuItem } from "../models";

// Public booking forms for the Round 12 models. Every one posts to a server action that re-checks prices and rules; nothing here is trusted.
type Look = { card: string; pill: string };
const styles = ({ card }: Look) => ({
  field: cn("h-12 w-full border border-[var(--s-line)] bg-[var(--s-bg)] px-4 text-[15px] outline-none transition focus:border-[var(--s-accent)]", card === "rounded-none" ? "" : "rounded-lg"),
  area: cn("w-full border border-[var(--s-line)] bg-[var(--s-bg)] px-4 py-3 text-[15px] outline-none transition focus:border-[var(--s-accent)]", card === "rounded-none" ? "" : "rounded-lg"),
  label: "mb-1 block text-[12.5px] font-semibold text-[var(--s-muted)]",
});
const shell = (card: string) => cn("grid gap-4 border border-[var(--s-line)] bg-[var(--s-soft)] p-5 sm:p-6", card);
const submitCls = (pill: string) => cn("inline-flex h-12 items-center justify-center gap-2 bg-[var(--s-accent)] px-6 text-[15px] font-semibold text-[var(--s-on-accent)] disabled:opacity-50", pill);
const Honey = ({ offerId }: { offerId: number }) => (<><input type="hidden" name="offer_id" value={offerId} /><input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" /></>);
const Err = ({ s }: { s?: { ok?: boolean; error?: string } }) => (s?.ok === false ? <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[14px] text-red-700">{s.error}</p> : null);

function Who({ look, message }: { look: Look; message?: string }) {
  const { field, area, label } = styles(look);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={label} htmlFor="xn">Your name</label><input id="xn" name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></div>
        <div><label className={label} htmlFor="xp">Phone / WhatsApp</label><input id="xp" name="phone" required inputMode="tel" autoComplete="tel" maxLength={24} className={field} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="xe">Email (optional)</label><input id="xe" name="email" type="email" maxLength={160} autoComplete="email" className={field} /></div>
      </div>
      {message && <div><label className={label} htmlFor="xm">{message}</label><textarea id="xm" name="message" rows={2} maxLength={1000} className={area} /></div>}
    </>
  );
}

/* ── Food & menu ───────────────────────────────────────────────────────────────────────────── */
export function MenuOrder({ offerId, items, serve, minOrder, prepMin, note, cta, card, pill }: { offerId: number; items: MenuItem[]; serve: string[]; minOrder?: number; prepMin?: number; note?: string; cta: string; card: string; pill: string }) {
  const look = { card, pill }; const { field, area, label } = styles(look);
  const [state, action, pending] = useActionState(createBookingAction, undefined);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [mode, setMode] = useState(serve[0] ?? "pickup");
  const total = items.reduce((a, it, i) => a + it.price * (qty[i] ?? 0), 0);
  const count = Object.values(qty).reduce((a, b) => a + b, 0);
  const cats = [...new Set(items.map((i) => i.cat || "Menu"))];
  const set = (i: number, d: number) => setQty((q) => ({ ...q, [i]: Math.max(0, Math.min(20, (q[i] ?? 0) + d)) }));
  const short = minOrder && total < minOrder ? minOrder - total : 0;
  const ModeLabel: Record<string, string> = { dine: "Dine in", pickup: "Pickup", delivery: "Delivery" };
  return (
    <form action={action} className={shell(card)}>
      <Honey offerId={offerId} />
      {items.map((_, i) => (qty[i] ? <input key={i} type="hidden" name={`q_${i}`} value={qty[i]} /> : null))}
      {cats.map((c) => (
        <div key={c}>
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--s-accent)]">{c}</p>
          <ul className="divide-y divide-[var(--s-line)] border border-[var(--s-line)] bg-[var(--s-bg)]">
            {items.map((it, i) => ((it.cat || "Menu") !== c ? null : (
              <li key={i} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[15px] font-semibold">{it.veg !== undefined && <Leaf className={cn("size-3.5", it.veg ? "text-emerald-600" : "text-red-600")} aria-label={it.veg ? "Veg" : "Non-veg"} />}{it.name}</p>
                  {it.desc && <p className="text-[12.5px] text-[var(--s-muted)]">{it.desc}</p>}
                  <p className="text-[14px] font-semibold">{formatINR(it.price)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {qty[i] ? (<>
                    <button type="button" onClick={() => set(i, -1)} aria-label={`Remove one ${it.name}`} className="grid size-9 place-items-center border border-[var(--s-line)]"><Minus className="size-4" /></button>
                    <span className="w-5 text-center text-[15px] font-semibold">{qty[i]}</span>
                  </>) : null}
                  <button type="button" onClick={() => set(i, 1)} aria-label={`Add ${it.name}`} className="grid size-9 place-items-center bg-[var(--s-accent)] text-[var(--s-on-accent)]"><Plus className="size-4" /></button>
                </div>
              </li>
            )))}
          </ul>
        </div>
      ))}
      <div>
        <p className={label}>How would you like it?</p>
        <div className="flex flex-wrap gap-2">
          {serve.map((m) => (
            <label key={m} className={cn("flex cursor-pointer items-center gap-2 border border-[var(--s-line)] bg-[var(--s-bg)] px-4 py-2.5 text-[14px] has-[:checked]:border-[var(--s-accent)] has-[:checked]:ring-1 has-[:checked]:ring-[var(--s-accent)]", pill)}>
              <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="accent-[var(--s-accent)]" />{ModeLabel[m] ?? m}
            </label>
          ))}
        </div>
      </div>
      {mode === "delivery" && <div><label className={label} htmlFor="ad">Delivery address</label><textarea id="ad" name="address" rows={2} required maxLength={300} className={area} />{note && <p className="mt-1 text-[12px] text-[var(--s-muted)]">{note}</p>}</div>}
      {mode === "dine" && <div className="grid gap-3 sm:grid-cols-2"><div><label className={label} htmlFor="tb">Table (if you know it)</label><input id="tb" name="table" maxLength={20} className={field} /></div><div><label className={label} htmlFor="gs">People</label><input id="gs" name="guests" type="number" min={1} max={99} className={field} /></div></div>}
      <div><label className={label} htmlFor="wh">{mode === "delivery" ? "Deliver around (optional)" : mode === "dine" ? "Arriving around (optional)" : "Pick up around (optional)"}</label><input id="wh" name="when" type="time" className={field} />{prepMin ? <p className="mt-1 text-[12px] text-[var(--s-muted)]">Usually ready in about {prepMin} minutes.</p> : null}</div>
      <Who look={look} message="Anything we should know? (allergies, less spicy…)" />
      <div className="flex items-baseline justify-between border-t border-[var(--s-line)] pt-3"><span className="text-[13px] text-[var(--s-muted)]">{count} item{count === 1 ? "" : "s"}</span><span className="text-2xl font-bold">{formatINR(total)}</span></div>
      {short > 0 && <p className="text-[13px] text-amber-700">Add {formatINR(short)} more to reach the minimum order of {formatINR(minOrder!)}.</p>}
      <Err s={state} />
      <button type="submit" disabled={pending || !count || short > 0} className={submitCls(pill)}>{pending && <Loader2 className="size-4 animate-spin" />} {cta}</button>
      <p className="text-[12px] text-[var(--s-muted)]">No payment is taken here. You get an order number, and the restaurant confirms and tells you how to pay.</p>
    </form>
  );
}

/* ── Memberships ───────────────────────────────────────────────────────────────────────────── */
export function PlanJoin({ offerId, today, price, setup, per, trial, cta, card, pill }: { offerId: number; today: string; price: number; setup?: number; per: string; trial?: number; cta: string; card: string; pill: string }) {
  const look = { card, pill }; const { field, label } = styles(look);
  const [state, action, pending] = useActionState(createBookingAction, undefined);
  return (
    <form action={action} className={shell(card)}>
      <Honey offerId={offerId} />
      <div><label className={label} htmlFor="st">Start on</label><input id="st" name="start" type="date" min={today} defaultValue={today} required className={field} />{trial ? <p className="mt-1 text-[12px] text-[var(--s-muted)]">Your first {trial} day{trial > 1 ? "s are" : " is"} free: the paid period starts after it.</p> : null}</div>
      <Who look={look} message="Anything we should know? (optional)" />
      <div className="flex items-baseline justify-between border-t border-[var(--s-line)] pt-3"><span className="text-[13px] text-[var(--s-muted)]">{per}{setup ? ` + ${formatINR(setup)} joining fee` : ""}</span><span className="text-2xl font-bold">{formatINR(price + (setup ?? 0))}</span></div>
      <Err s={state} />
      <button type="submit" disabled={pending} className={submitCls(pill)}>{pending && <Loader2 className="size-4 animate-spin" />} {cta}</button>
      <p className="text-[12px] text-[var(--s-muted)]">No payment is taken here. The business activates your membership and tells you how to pay. It does not renew by itself: they renew it when you pay again.</p>
    </form>
  );
}

/* ── Donations & crowdfunding ──────────────────────────────────────────────────────────────── */
export function Donate({ offerId, amounts, allowAny, ended, cta, card, pill }: { offerId: number; amounts: number[]; allowAny: boolean; ended: boolean; cta: string; card: string; pill: string }) {
  const look = { card, pill }; const { field, label } = styles(look);
  const [state, action, pending] = useActionState(createBookingAction, undefined);
  const [pick, setPick] = useState<number | "other">(amounts[1] ?? amounts[0] ?? 500);
  if (ended) return <p className={cn("border border-[var(--s-line)] bg-[var(--s-soft)] p-5 text-[15px]", card)}>This campaign has ended. Thank you to everyone who supported it.</p>;
  return (
    <form action={action} className={shell(card)}>
      <Honey offerId={offerId} />
      <div>
        <p className={label}>Choose an amount</p>
        <div className="flex flex-wrap gap-2">
          {amounts.map((a) => (
            <label key={a} className={cn("cursor-pointer border border-[var(--s-line)] bg-[var(--s-bg)] px-4 py-2.5 text-[15px] font-semibold has-[:checked]:border-[var(--s-accent)] has-[:checked]:bg-[var(--s-accent)] has-[:checked]:text-[var(--s-on-accent)]", pill)}>
              <input type="radio" className="sr-only" name="amount_pick" checked={pick === a} onChange={() => setPick(a)} />{formatINR(a)}
            </label>
          ))}
          {allowAny && <label className={cn("cursor-pointer border border-[var(--s-line)] bg-[var(--s-bg)] px-4 py-2.5 text-[15px] font-semibold has-[:checked]:border-[var(--s-accent)] has-[:checked]:bg-[var(--s-accent)] has-[:checked]:text-[var(--s-on-accent)]", pill)}><input type="radio" className="sr-only" name="amount_pick" checked={pick === "other"} onChange={() => setPick("other")} />Other</label>}
        </div>
        {pick === "other" ? <input name="amount" type="number" min={10} step="1" required placeholder="Amount in ₹" aria-label="Amount in rupees" className={cn(field, "mt-3")} /> : <input type="hidden" name="amount" value={pick} />}
      </div>
      <Who look={look} message="A message of support (optional)" />
      <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="anonymous" className="size-4 accent-[var(--s-accent)]" /> Don&apos;t show my name publicly</label>
      <Err s={state} />
      <button type="submit" disabled={pending} className={submitCls(pill)}>{pending && <Loader2 className="size-4 animate-spin" />} {cta}</button>
      <p className="text-[12px] text-[var(--s-muted)]">This records your pledge. No money moves on this page: the organisers tell you how to give, and mark your gift as received.</p>
    </form>
  );
}

/* ── Auctions & tenders ────────────────────────────────────────────────────────────────────── */
export function BidBox({ offerId, minNext, tender, ended, card, pill }: { offerId: number; minNext: number; tender: boolean; ended: boolean; card: string; pill: string }) {
  const look = { card, pill }; const { field, label } = styles(look);
  const router = useRouter();
  const [state, action, pending] = useActionState(placeBidAction, undefined);
  useEffect(() => { if (state?.ok) router.refresh(); }, [state, router]);
  if (ended) return <p className={cn("border border-[var(--s-line)] bg-[var(--s-soft)] p-5 text-[15px]", card)}>Bidding has closed.</p>;
  return (
    <form action={action} className={shell(card)}>
      <Honey offerId={offerId} />
      <div><label className={label} htmlFor="bd">{tender ? "Your sealed bid (₹)" : `Your bid (₹), at least ${formatINR(minNext)}`}</label><input id="bd" name="amount" type="number" min={minNext} step="any" required defaultValue={minNext || ""} className={field} /></div>
      <Who look={look} message="Note to the seller (optional)" />
      {state?.ok && <p role="status" className="border border-emerald-300 bg-emerald-50 px-4 py-3 text-[14px] text-emerald-800">{state.message}</p>}
      <Err s={state} />
      <button type="submit" disabled={pending} className={submitCls(pill)}>{pending && <Loader2 className="size-4 animate-spin" />} {tender ? "Submit bid" : "Place bid"}</button>
      <p className="text-[12px] text-[var(--s-muted)]">{tender ? "Bids are sealed: the seller compares all of them after closing." : "A bid is a promise to buy if you win. The seller contacts the winner to complete the sale and payment."}</p>
    </form>
  );
}
