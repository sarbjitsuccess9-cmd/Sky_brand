"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Field, FormError, Input } from "@/components/ui/Form";
import { Badge } from "@/components/ui/Bits";
import { SubmitButton, useActionToast } from "@/features/engine/shared/client";
import { formatINR } from "@/lib/format";
import { addSlotsAction, updateSlotAction } from "../actions";
import { showWhen } from "../calc";
import { STATUS_LABEL } from "../models";
import type { Offer, Slot } from "../types";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AddSlots({ offer }: { offer: Offer }) {
  const router = useRouter();
  const [state, action] = useActionState(addSlotsAction, undefined);
  useActionToast(state, () => router.refresh());
  const tiers = offer.data.tiers?.length ? offer.data.tiers : ["Standard"];
  const noun = offer.kind === "route" ? "departures" : "sessions";
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="offer_id" value={offer.id} />
      <FormError message={state?.ok === false ? state.error : null} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First date"><Input name="from" type="date" required /></Field>
        <Field label="Last date" hint="Same as first for a single day."><Input name="to" type="date" /></Field>
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-medium">Which days</p>
        <div className="flex flex-wrap gap-2">
          {WD.map((d, i) => (
            <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[13px] has-[:checked]:border-brand has-[:checked]:bg-brand-50 has-[:checked]:font-semibold">
              <input type="checkbox" name="dow" value={i} defaultChecked className="sr-only" /> {d}
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Times (24-hour)" hint="Comma separated: 06:30, 18:00"><Input name="times" required placeholder="06:30, 18:00" /></Field>
        <Field label={offer.kind === "route" ? "Seats" : "Tickets"}><Input name="capacity" type="number" min={1} defaultValue={offer.capacity} /></Field>
        <Field label="Trip / session length (min)"><Input name="duration_min" type="number" min={0} placeholder="0 = not shown" /></Field>
      </div>
      <Field label={offer.kind === "route" ? "Flight / bus / train number (optional)" : "Reference (optional)"}><Input name="ref" maxLength={40} placeholder={offer.kind === "route" ? "SB-204" : ""} /></Field>
      <div>
        <p className="mb-1.5 text-[13px] font-medium">Fare for each type</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {tiers.map((t) => <Field key={t} label={t}><Input name={`fare_${t}`} inputMode="decimal" placeholder="₹" /></Field>)}
        </div>
      </div>
      <SubmitButton>Add {noun}</SubmitButton>
    </form>
  );
}

function SlotOp({ slot, op, label, danger, confirm, extra }: { slot: Slot; op: string; label: string; danger?: boolean; confirm?: string; extra?: React.ReactNode }) {
  const router = useRouter();
  const [state, action] = useActionState(updateSlotAction, undefined);
  useActionToast(state, () => router.refresh());
  return (
    <form action={action} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }} className="inline-flex items-center gap-1">
      <input type="hidden" name="id" value={slot.id} /><input type="hidden" name="op" value={op} />
      {extra}
      <SubmitButton size="sm" variant={danger ? "danger" : "outline"}>{label}</SubmitButton>
    </form>
  );
}

export function SlotRows({ offer, slots }: { offer: Offer; slots: Slot[] }) {
  const [delay, setDelay] = useState<Record<number, string>>({});
  if (!slots.length) return <p className="text-[14px] text-muted">Nothing scheduled yet. Add dates above and customers can book.</p>;
  return (
    <ul className="divide-y divide-line">
      {slots.map((s) => {
        const left = s.capacity - s.booked;
        return (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-[10rem] flex-1">
              <p className="text-[14px] font-semibold">{showWhen(s.starts_at)}{s.ref ? <span className="ml-2 text-muted">{s.ref}</span> : null}</p>
              <p className="text-[12.5px] text-muted">{Object.entries(s.fares).map(([t, p]) => `${t} ${formatINR(p)}`).join(" · ")}</p>
            </div>
            <p className="text-[13px]"><b>{s.booked}</b>/{s.capacity} {offer.kind === "route" ? "seats" : "tickets"}{left <= 0 ? " · full" : ""}</p>
            <Badge tone={s.status === "cancelled" ? "sale" : s.status === "closed" ? "muted" : s.status === "delayed" ? "warn" : "ok"}>
              {s.status === "delayed" ? `Delayed ${s.delay_min} min` : s.status === "open" ? "On sale" : STATUS_LABEL[s.status] ?? s.status}
            </Badge>
            <div className="flex flex-wrap items-center gap-1.5">
              <a href={`/engine/bookings?slot=${s.id}`} className="text-[13px] font-semibold text-brand">{offer.kind === "route" ? "Manifest" : "Guest list"}</a>
              {s.status !== "cancelled" && (
                <>
                  <SlotOp slot={s} op="delay" label="Set delay" extra={<Input name="delay_min" type="number" min={0} max={1440} placeholder="min" value={delay[s.id] ?? ""} onChange={(e) => setDelay({ ...delay, [s.id]: e.target.value })} className="h-8 w-20 text-[13px]" />} />
                  {s.status === "closed" ? <SlotOp slot={s} op="open" label="Reopen" /> : <SlotOp slot={s} op="close" label="Stop sales" />}
                  <SlotOp slot={s} op="cancel" label="Cancel" danger confirm="Cancel this one? Every open booking on it is marked cancelled." />
                </>
              )}
              {s.booked === 0 && <SlotOp slot={s} op="delete" label="Delete" danger />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
