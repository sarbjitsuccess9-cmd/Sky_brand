"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { shrinkAll } from "@/lib/imageShrink";
import { SubmitButton, useActionToast } from "@/features/engine/shared/client";
import { saveOfferAction } from "../actions";
import { DAYS, DAY_LABEL, DEFAULT_TIERS, MODELS, PERIODS, ROUTE_MODES, type OfferKind } from "../models";
import type { Offer } from "../types";

const meta = (kind: OfferKind) => MODELS.find((m) => m.kind === kind)!;

/** One form for every kind of offer: route, room, service, event, quote line, listing. Fields change with the kind. */
export function OfferForm({ kind, offer }: { kind: OfferKind; offer?: Offer }) {
  const router = useRouter();
  const [state, action] = useActionState(saveOfferAction, undefined);
  useActionToast(state, (s) => { if (!offer && s.id) router.push(`/engine/offers/${s.id}`); else router.refresh(); });
  const m = meta(kind);
  const d = offer?.data ?? {};
  const [mode, setMode] = useState(d.mode ?? "bus");
  const [photo, setPhoto] = useState<string | null>(offer?.image ?? null);
  const [file, setFile] = useState<File | null>(null);
  const seasons = (d.seasons ?? []).map((s) => `${s.from} to ${s.to} = ${s.price}`).join("\n");
  const menuText = (d.items ?? []).map((i) => [i.name, i.price, i.veg === true ? "veg" : i.veg === false ? "nonveg" : "", i.cat ?? "", i.desc ?? ""].join(" | ")).join("\n");
  const tiersDefault = (d.tiers ?? (kind === "route" ? DEFAULT_TIERS[mode] : kind === "event" ? ["General"] : [])).join(", ");

  return (
    <form
      action={(fd) => {
        if (file) fd.set("image_file", file);
        fd.delete("image_pick");
        return action(fd);
      }}
      className="space-y-6"
    >
      {offer && <input type="hidden" name="id" value={offer.id} />}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="image" value={photo && !file ? photo : ""} />
      <FormError message={state?.ok === false ? state.error : null} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={kind === "route" ? "Route name" : kind === "room" ? "Room / space name" : kind === "service" ? "Service name" : kind === "event" ? "Event or pass name" : kind === "quote" ? "What you quote on" : kind === "menu" ? "Menu or restaurant name" : kind === "plan" ? "Plan name" : kind === "auction" ? "What you are selling or tendering" : kind === "campaign" ? "Campaign title" : "Listing title"} className="sm:col-span-2">
          <Input name="title" defaultValue={offer?.title} required minLength={3} maxLength={160} placeholder={kind === "route" ? "Delhi to Jaipur Volvo AC" : kind === "room" ? "Deluxe sea-view room" : kind === "service" ? "Haircut & styling" : kind === "event" ? "Sunset heritage walk" : kind === "quote" ? "Bulk packaging & freight" : kind === "menu" ? "Lunch & dinner menu" : kind === "plan" ? "Gold membership" : kind === "auction" ? "Vintage Royal Enfield, 1978" : kind === "campaign" ? "Books for 200 village children" : "3 BHK flat, Sector 21"} />
        </Field>

        {kind === "route" && (
          <>
            <Field label="From"><Input name="from_place" defaultValue={offer?.from_place ?? ""} required placeholder="Delhi" /></Field>
            <Field label="To"><Input name="to_place" defaultValue={offer?.to_place ?? ""} required placeholder="Jaipur" /></Field>
            <Field label="Type of travel">
              <Select name="mode" value={mode} onChange={(e) => setMode(e.target.value)}>
                {ROUTE_MODES.map((x) => <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>)}
              </Select>
            </Field>
            <Field label="Operator / carrier" hint="Airline, bus company, train name or your fleet."><Input name="carrier" defaultValue={d.carrier ?? ""} placeholder="Sky Express" /></Field>
            <Field label="Fare types (classes)" hint={`Comma separated. Each gets its own price on every departure. Suggested: ${DEFAULT_TIERS[mode]?.join(", ")}`} className="sm:col-span-2">
              <Input key={mode} name="tiers" defaultValue={tiersDefault} />
            </Field>
            <Field label="Seats per departure" hint="Default. You can change it for each departure."><Input name="capacity" type="number" min={1} defaultValue={offer?.capacity ?? 40} /></Field>
            <Field label="Starting fare (optional)" hint="Shown on cards. If blank we show the lowest fare of the next departures."><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} placeholder="799" /></Field>
          </>
        )}

        {kind === "event" && (
          <>
            <Field label="City / venue"><Input name="city" defaultValue={offer?.city ?? ""} placeholder="Jaipur, Amer Fort" /></Field>
            <Field label="Seats / tickets per session"><Input name="capacity" type="number" min={1} defaultValue={offer?.capacity ?? 100} /></Field>
            <Field label="Ticket types" hint="Comma separated, e.g. Adult, Child, VIP. Each gets its own price per session." className="sm:col-span-2"><Input name="tiers" defaultValue={tiersDefault} /></Field>
            <Field label="Starting price (optional)"><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} /></Field>
          </>
        )}

        {kind === "room" && (
          <>
            <Field label="City / area"><Input name="city" defaultValue={offer?.city ?? ""} placeholder="Goa, Candolim" /></Field>
            <Field label="How many of these do you have?" hint="Rooms, halls or cars of this type."><Input name="capacity" type="number" min={1} defaultValue={offer?.capacity ?? 5} /></Field>
            <Field label="Normal price per night"><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} required placeholder="4500" /></Field>
            <Field label="Max guests per unit"><Input name="max_guests" type="number" min={1} defaultValue={d.max_guests ?? 2} /></Field>
            <Field label="Minimum nights"><Input name="min_stay" type="number" min={1} max={30} defaultValue={d.min_stay ?? 1} /></Field>
            <Field label="Advance to hold (% , optional)" hint="Shown to guests; you collect it yourself."><Input name="deposit_pct" type="number" min={0} max={100} defaultValue={d.deposit_pct ?? ""} /></Field>
            <Field label="Check-in time"><Input name="checkin" type="time" defaultValue={d.checkin ?? "14:00"} /></Field>
            <Field label="Check-out time"><Input name="checkout" type="time" defaultValue={d.checkout ?? "11:00"} /></Field>
            <Field label="Amenities" hint="Comma separated: AC, Wi-Fi, Breakfast, Pool view" className="sm:col-span-2"><Input name="amenities" defaultValue={(d.amenities ?? []).join(", ")} /></Field>
            <Field label="Seasonal prices" hint="One per line: 2026-12-20 to 2027-01-05 = 9000. Peak dates override the normal price." className="sm:col-span-2">
              <Textarea name="seasons" defaultValue={seasons} className="min-h-20 font-mono text-[13px]" placeholder="2026-12-20 to 2027-01-05 = 9000" />
            </Field>
          </>
        )}

        {kind === "service" && (
          <>
            <Field label="City / location"><Input name="city" defaultValue={offer?.city ?? ""} /></Field>
            <Field label="Price per session"><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} placeholder="500" /></Field>
            <Field label="Session length (minutes)"><Input name="duration_min" type="number" min={5} defaultValue={offer?.duration_min ?? 30} /></Field>
            <Field label="People at the same time" hint="1 for a one-to-one service, more for a class."><Input name="capacity" type="number" min={1} defaultValue={offer?.capacity ?? 1} /></Field>
            <Field label="Break between sessions (min)"><Input name="gap_min" type="number" min={0} defaultValue={d.gap_min ?? 0} /></Field>
            <Field label="Book at least … hours ahead"><Input name="lead_hours" type="number" min={0} defaultValue={d.lead_hours ?? 2} /></Field>
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-[13px] font-medium">Weekly hours <span className="font-normal text-muted">(leave blank = closed)</span></p>
              <div className="grid gap-2 sm:grid-cols-2">
                {DAYS.map((day) => (
                  <div key={day} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                    <span className="w-20 text-[13px] font-semibold">{DAY_LABEL[day]}</span>
                    <Input name={`open_${day}`} type="time" className="h-9 w-28" defaultValue={d.hours?.[day]?.[0] ?? (offer ? "" : day === "sun" ? "" : "10:00")} />
                    <span className="text-muted">to</span>
                    <Input name={`close_${day}`} type="time" className="h-9 w-28" defaultValue={d.hours?.[day]?.[1] ?? (offer ? "" : day === "sun" ? "" : "19:00")} />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {(kind === "quote" || kind === "listing") && (
          <>
            <Field label="City / area"><Input name="city" defaultValue={offer?.city ?? ""} /></Field>
            <Field label={kind === "quote" ? "Prices start at (optional)" : "Price / rent / fee (optional)"}><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} /></Field>
            <input type="hidden" name="capacity" value="1" />
          </>
        )}

        {kind === "menu" && (
          <>
            <Field label="City / area"><Input name="city" defaultValue={offer?.city ?? ""} /></Field>
            <Field label="Minimum order (₹, optional)"><Input name="min_order" inputMode="numeric" defaultValue={d.min_order ?? ""} /></Field>
            <Field label="Dishes" hint="One per line: name | price | veg or nonveg | category | short description. Prices are re-checked on every order." className="sm:col-span-2">
              <Textarea name="items" defaultValue={menuText} required className="min-h-52 font-mono text-[13px]" placeholder={"Paneer tikka | 280 | veg | Starters | Smoky cottage cheese\nButter chicken | 360 | nonveg | Mains\nMasala chai | 40 | veg | Drinks"} />
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-[13px] font-medium">How customers can get it</p>
              <div className="flex flex-wrap gap-4 text-[14px]">
                {([["dine", "Dine in"], ["pickup", "Pickup"], ["delivery", "Delivery"]] as const).map(([v, l]) => (
                  <label key={v} className="flex items-center gap-2"><input type="checkbox" name="serve" value={v} defaultChecked={(d.serve ?? ["pickup"]).includes(v)} className="size-4 accent-brand" /> {l}</label>
                ))}
              </div>
            </div>
            <Field label="Usual preparation time (minutes)"><Input name="prep_min" type="number" min={0} max={240} defaultValue={d.prep_min ?? ""} /></Field>
            <Field label="Delivery note" hint="Areas you deliver to, charges, timings."><Input name="delivery_note" defaultValue={d.delivery_note ?? ""} maxLength={200} /></Field>
          </>
        )}

        {kind === "plan" && (
          <>
            <Field label="Billing period">
              <Select name="period" defaultValue={d.period ?? "month"}>{Object.entries(PERIODS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</Select>
            </Field>
            <Field label="Price per period (₹)"><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} required placeholder="1500" /></Field>
            <Field label="Joining fee (₹, optional)"><Input name="setup_fee" inputMode="decimal" defaultValue={d.setup_fee ?? ""} /></Field>
            <Field label="Free trial days (optional)"><Input name="trial_days" type="number" min={0} max={90} defaultValue={d.trial_days ?? ""} /></Field>
            <Field label="What members get" hint="One per line." className="sm:col-span-2"><Textarea name="benefits" defaultValue={(d.benefits ?? []).join("\n")} className="min-h-24" placeholder={"Unlimited access\nOne guest pass a month"} /></Field>
            <input type="hidden" name="capacity" value="1" />
          </>
        )}

        {kind === "auction" && (
          <>
            <Field label="Format">
              <Select name="tender" defaultValue={d.tender ? "on" : ""}><option value="">Open auction: highest bid wins, bids can be seen</option><option value="on">Sealed tender: you compare all bids after closing</option></Select>
            </Field>
            <Field label="Bidding closes (India time)"><Input name="ends_at" type="datetime-local" defaultValue={d.ends_at ?? ""} required /></Field>
            <Field label="Starting bid / minimum bid (₹)"><Input name="price_from" inputMode="decimal" defaultValue={offer?.price_from ?? ""} required /></Field>
            <Field label="Minimum raise (₹)" hint="Open auction only."><Input name="step" inputMode="decimal" defaultValue={d.step ?? 100} /></Field>
            <Field label="Reserve price (₹, optional)" hint="Open auction: if the top bid is below it, closing awards nothing."><Input name="reserve" inputMode="decimal" defaultValue={d.reserve ?? ""} /></Field>
            <Field label="City / location"><Input name="city" defaultValue={offer?.city ?? ""} /></Field>
            <label className="flex items-center gap-2 text-[14px] sm:col-span-2"><input type="checkbox" name="show_bids" defaultChecked={!!d.show_bids} className="size-4 accent-brand" /> Show bid amounts publicly on a tender (otherwise only the number of bids)</label>
            <input type="hidden" name="capacity" value="1" />
          </>
        )}

        {kind === "campaign" && (
          <>
            <Field label="Goal (₹)"><Input name="goal" inputMode="decimal" defaultValue={d.goal ?? ""} required placeholder="250000" /></Field>
            <Field label="Last day (optional)"><Input name="ends_on" type="date" defaultValue={d.ends_on ?? ""} /></Field>
            <Field label="Suggested amounts (₹)" hint="Comma separated, up to 6."><Input name="amounts" defaultValue={(d.amounts ?? [500, 1000, 2500, 5000]).join(", ")} /></Field>
            <Field label="City / area"><Input name="city" defaultValue={offer?.city ?? ""} /></Field>
            <label className="flex items-center gap-2 text-[14px] sm:col-span-2"><input type="checkbox" name="allow_any" defaultChecked={!!d.allow_any} className="size-4 accent-brand" /> Let supporters type any amount</label>
            <input type="hidden" name="capacity" value="1" />
          </>
        )}

        <Field label="Short line" hint="One sentence on the card." className="sm:col-span-2"><Input name="summary" defaultValue={offer?.summary ?? ""} maxLength={600} /></Field>
        <Field label="Details" className="sm:col-span-2"><Textarea name="description" defaultValue={offer?.description ?? ""} placeholder="What's included, the route stops, house rules, what to bring…" /></Field>
        <Field label="Policies" hint="Cancellation, baggage, ID needed, refund rules. Shown on the booking page." className="sm:col-span-2"><Textarea name="policies" defaultValue={d.policies ?? ""} className="min-h-20" /></Field>
      </div>

      <div>
        <p className="mb-1.5 text-[13px] font-medium">Photo</p>
        <div className="flex items-center gap-3">
          <div className="grid size-20 place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-mist text-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {file ? <img src={URL.createObjectURL(file)} alt="" className="size-full object-cover" /> : photo ? <img src={photo} alt="" className="size-full object-cover" /> : <ImagePlus className="size-6" />}
          </div>
          <label className="cursor-pointer rounded-xl border border-line px-4 py-2 text-[13px] font-semibold hover:border-brand">
            {photo || file ? "Change photo" : "Add photo"}
            <input type="file" name="image_pick" accept="image/png,image/jpeg,image/webp,image/heic" className="sr-only"
              onChange={async (e) => { const [f] = await shrinkAll(Array.from(e.target.files ?? []).slice(0, 1)); if (f) setFile(f); }} />
          </label>
          {(photo || file) && <button type="button" onClick={() => { setFile(null); setPhoto(null); }} className="text-[13px] font-semibold text-sale">Remove</button>}
        </div>
        {!photo && !file && offer?.image && <input type="hidden" name="remove_image" value="1" />}
      </div>

      <div className="flex flex-wrap gap-5 rounded-2xl bg-mist p-4 text-[14px]">
        {(kind === "route" || kind === "event" || kind === "room" || kind === "service" || kind === "menu") && (
          <label className="flex items-center gap-2"><input type="checkbox" name="auto_confirm" defaultChecked={!!d.auto_confirm} className="size-4 accent-brand" /> Confirm bookings automatically (otherwise you confirm each one)</label>
        )}
        <label className="flex items-center gap-2"><input type="checkbox" name="paused" defaultChecked={offer?.status === "paused"} className="size-4 accent-brand" /> Hide from my store for now</label>
      </div>

      <div className="flex gap-3"><SubmitButton>{offer ? "Save changes" : m.addLabel}</SubmitButton></div>
    </form>
  );
}
