"use client";

import { useState } from "react";
import { Clock, ExternalLink, Mail, MapPin, Phone, Warehouse } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import { formatDate, formatINR } from "@/lib/format";
import { PayButton } from "@/features/payments/components/PayButton";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { bookWarehouseAction, cancelBookingAction, markBookingPendingAction } from "../actions";
import type { BookingRow, StoreRow } from "../types";
import type { Theme } from "./theme";
import { Spin, useRun } from "./hooks";

export const mapsUrl = (s: Pick<StoreRow, "name" | "address_line" | "city" | "pincode" | "lat" | "lng">) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.lat !== null && s.lng !== null ? `${s.lat},${s.lng}` : `${s.name}, ${s.address_line}, ${s.city} ${s.pincode}`)}`;

const BOOK_LABEL: Record<string, string> = { requested: "Requested", quoted: "Quoted", confirmed: "Confirmed", active: "Active", ended: "Ended", cancelled: "Cancelled" };

export function WarehouseTab({ stores, bookings, t }: { stores: StoreRow[]; bookings: BookingRow[]; t: Theme }) {
  const { run, pending } = useRun();
  const [store, setStore] = useState<StoreRow | null>(null);
  const [f, setF] = useState({ space_sqft: "200", duration_months: "3", goods_type: "", start_date: "", contact_phone: "", notes: "" });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const est = store?.rate_per_sqft ? store.rate_per_sqft * Number(f.space_sqft || 0) * Number(f.duration_months || 0) : null;

  return (
    <div className="space-y-6">
      {stores.length === 0 && <div className={cn(t.card, "p-10 text-center text-[14px]", t.muted)}>Sky Brand warehouses are opening soon. Tell us your city and we'll let you know.</div>}
      <div className="grid gap-4 lg:grid-cols-2">
        {stores.map((s) => (
          <article key={s.id} className={cn(t.card, "overflow-hidden")}>
            {s.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.image} alt="" className="h-40 w-full object-cover" />
            )}
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold", t.accentBg)}><Warehouse className="size-3" /> Sky {s.kind}</span>
                {s.nearby && <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", t.ok)}>Warehousing available near you</span>}
              </div>
              <h3 className={cn("font-display text-lg font-bold", t.strong)}>{s.name}</h3>
              <p className={cn("flex gap-1.5 text-[13.5px]", t.muted)}><MapPin className="mt-0.5 size-4 shrink-0" /> {s.address_line}, {s.city}, {s.state} {s.pincode}</p>
              {s.hours && <p className={cn("flex items-center gap-1.5 text-[13px]", t.muted)}><Clock className="size-4" /> {s.hours}</p>}
              <div className="flex flex-wrap gap-1.5">
                {s.services.map((x) => (
                  <span key={x} className={cn("rounded-full px-2.5 py-1 text-[12px]", t.soft, t.strong)}>{x}</span>
                ))}
              </div>
              <div className={cn("flex flex-wrap gap-x-5 gap-y-1 text-[13px]", t.strong)}>
                {s.capacity_sqft && <span><b>{s.capacity_sqft.toLocaleString("en-IN")}</b> sq ft site</span>}
                {s.rate_per_sqft && <span><b>{formatINR(s.rate_per_sqft)}</b> / sq ft / month</span>}
              </div>
              <ul className={cn("space-y-1.5 border-t pt-3 text-[13px]", t.line, t.strong)}>
                {s.contacts.map((c) => (
                  <li key={c.role} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="font-semibold">{c.name}</span>
                    <span className={t.muted}>{c.role}</span>
                    {c.phone && <a href={`tel:${c.phone}`} className={cn("inline-flex items-center gap-1", t.accent)}><Phone className="size-3.5" /> {c.phone}</a>}
                    {c.email && <a href={`mailto:${c.email}`} className={cn("inline-flex items-center gap-1", t.accent)}><Mail className="size-3.5" /> {c.email}</a>}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <button className={t.btn} onClick={() => setStore(s)}>Book space</button>
                <a href={mapsUrl(s)} target="_blank" rel="noreferrer" className={t.btnOut}><ExternalLink className="size-4" /> Open in Maps</a>
              </div>
            </div>
          </article>
        ))}
      </div>

      <section className={cn(t.card, "p-4 sm:p-5")}>
        <h3 className={cn("font-display text-[16px] font-bold", t.strong)}>Your warehouse bookings</h3>
        {bookings.length === 0 ? (
          <p className={cn("mt-2 text-[13.5px]", t.muted)}>No bookings yet. Request space above and the warehouse team will confirm it.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13.5px]">
              <thead>
                <tr className={cn("text-left text-[11px] uppercase tracking-wider", t.faint)}>
                  <th className="py-2 pr-3">Site</th><th className="pr-3">Space</th><th className="pr-3">Goods</th><th className="pr-3">Estimate</th><th className="pr-3">Status</th><th />
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id} className={cn("border-t", t.line, t.strong)}>
                    <td className="py-2.5 pr-3"><p className="font-medium">{b.store_name}</p><p className={cn("text-[11.5px]", t.muted)}>#{b.id} · {formatDate(b.created_at)}</p></td>
                    <td className="pr-3">{b.space_sqft} sq ft · {b.duration_months} mo</td>
                    <td className="pr-3">{b.goods_type}</td>
                    <td className="pr-3 tabular-nums">{b.est_amount ? formatINR(b.est_amount) : "—"}</td>
                    <td className="pr-3"><span className={cn("rounded-full px-2.5 py-0.5 text-[11.5px] font-bold", b.status === "confirmed" || b.status === "active" ? t.ok : b.status === "cancelled" ? t.bad : t.soft)}>{BOOK_LABEL[b.status]}</span>{b.payment_status === "paid" && <span className={cn("ml-1.5 text-[11.5px]", t.muted)}>1st month paid</span>}{b.payment_status === "pending" && <span className={cn("ml-1.5 text-[11.5px]", t.muted)}>team will call</span>}</td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-1.5">
                        {b.est_amount && b.payment_status === "unpaid" && ["requested", "quoted", "confirmed"].includes(b.status) && (
                          <PayButton
                            size="sm"
                            label="Pay 1st month"
                            input={{ purpose: "warehouse", refId: String(b.id), amount: b.est_amount / b.duration_months, gstPercent: 18, description: `Warehousing — ${b.store_name}` }}
                            onDone={(r) => r === "offline" && run(() => markBookingPendingAction(b.id))}
                          />
                        )}
                        {["requested", "quoted"].includes(b.status) && b.payment_status !== "paid" && <button className={t.btnSmOut} disabled={pending} onClick={() => run(() => cancelBookingAction(b.id))}>Cancel</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <CallbackButton topic="warehouse" label="Talk to the warehouse team" />
          <LiveChatButton topic="warehouse" variant="outline" label="Live chat" />
        </div>
      </section>

      <Sheet open={!!store} onClose={() => setStore(null)} title={store ? `Book space — ${store.name}` : ""}>
        {store && (
          <form
            className={cn("space-y-3 p-5", t.strong)}
            onSubmit={(e) => {
              e.preventDefault();
              run(() => bookWarehouseAction({ store_id: store.id, ...f, space_sqft: Number(f.space_sqft), duration_months: Number(f.duration_months) }), () => setStore(null));
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[13px] font-semibold">Space (sq ft)<input required type="number" min={50} value={f.space_sqft} onChange={(e) => set("space_sqft", e.target.value)} className={cn(t.input, "mt-1")} /></label>
              <label className="text-[13px] font-semibold">For (months)<input required type="number" min={1} max={36} value={f.duration_months} onChange={(e) => set("duration_months", e.target.value)} className={cn(t.input, "mt-1")} /></label>
            </div>
            <label className="block text-[13px] font-semibold">What will you store?<input required value={f.goods_type} onChange={(e) => set("goods_type", e.target.value)} placeholder="e.g. Packaged tea, 200 cartons" className={cn(t.input, "mt-1")} /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[13px] font-semibold">Start date<input type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} className={cn(t.input, "mt-1")} /></label>
              <label className="text-[13px] font-semibold">Phone<input value={f.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} placeholder="So we can call you" className={cn(t.input, "mt-1")} /></label>
            </div>
            <textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} rows={3} maxLength={1000} placeholder="Anything special — racking, cold storage, daily dispatch…" className={t.textarea} aria-label="Notes" />
            {est !== null && (
              <p className={cn("rounded-xl p-3 text-[13px]", t.soft)}>
                Estimate: <b className="tabular-nums">{formatINR(est)}</b> for {f.duration_months} month(s) + 18% GST. The team confirms the final quote.
              </p>
            )}
            <button className={cn(t.btn, "w-full")} disabled={pending}><Spin on={pending} /> Send request</button>
          </form>
        )}
      </Sheet>
    </div>
  );
}
