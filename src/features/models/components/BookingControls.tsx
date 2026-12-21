"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { ScanLine } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { SubmitButton, useActionToast } from "@/features/engine/shared/client";
import { closeAuctionAction, deleteOfferAction, renewMembershipAction, saveModelsAction, sendQuoteAction, setBookingStatusAction, validateCodeAction } from "../actions";
import { MODELS, type ModelKey } from "../models";

/** Gate / boarding desk: type or scan a booking code. */
export function GateCheck() {
  const [state, action] = useActionState(validateCodeAction, undefined);
  useActionToast(state);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Boarding / gate code" className="min-w-[14rem] flex-1">
        <Input name="code" autoComplete="off" autoCapitalize="characters" placeholder="SB-XXXXXXX" className="font-mono uppercase tracking-wider" />
      </Field>
      <SubmitButton variant="dark"><ScanLine className="size-4" /> Check in</SubmitButton>
      {state?.at && <p role="status" className={`basis-full text-[14px] font-semibold ${state.ok ? "text-ok" : "text-sale"}`}>{state.ok ? state.message : state.error}</p>}
    </form>
  );
}

export function StatusButton({ id, status, label, variant = "outline" }: { id: number; status: string; label: string; variant?: "primary" | "outline" | "danger" | "dark" }) {
  const router = useRouter();
  const [state, action] = useActionState(setBookingStatusAction, undefined);
  useActionToast(state, () => router.refresh());
  return (
    <form action={action} className="inline">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} />
      <SubmitButton size="sm" variant={variant}>{label}</SubmitButton>
    </form>
  );
}

/** Close bidding. With a bid id it awards that bid (tenders); without, the highest bid wins. */
export function AwardButton({ offerId, bidId, label, variant = "outline" }: { offerId: number; bidId?: number; label: string; variant?: "primary" | "outline" | "danger" | "dark" }) {
  const router = useRouter();
  const [state, action] = useActionState(closeAuctionAction, undefined);
  useActionToast(state, () => router.refresh());
  return (
    <form action={action} onSubmit={(e) => { if (!window.confirm(bidId ? "Award to this bidder and close bidding?" : "Close bidding now?")) e.preventDefault(); }} className="inline">
      <input type="hidden" name="offer_id" value={offerId} />{bidId ? <input type="hidden" name="bid_id" value={bidId} /> : null}
      <SubmitButton size="sm" variant={variant}>{label}</SubmitButton>
    </form>
  );
}

export function RenewButton({ id }: { id: number }) {
  const router = useRouter();
  const [state, action] = useActionState(renewMembershipAction, undefined);
  useActionToast(state, () => router.refresh());
  return (<form action={action} className="inline"><input type="hidden" name="id" value={id} /><SubmitButton size="sm" variant="outline">Renew one period</SubmitButton></form>);
}

export function QuoteForm({ id, current }: { id: number; current?: { amount: number | null; note: string | null; until: string | null } }) {
  const router = useRouter();
  const [state, action] = useActionState(sendQuoteAction, undefined);
  useActionToast(state, () => router.refresh());
  return (
    <form action={action} className="mt-3 grid gap-2 rounded-xl bg-mist p-3 sm:grid-cols-[8rem_1fr_9rem_auto] sm:items-end">
      <input type="hidden" name="id" value={id} />
      <Field label="Your price (₹)"><Input name="quote_amount" inputMode="decimal" required defaultValue={current?.amount ?? ""} /></Field>
      <Field label="Note to the customer"><Textarea name="quote_note" defaultValue={current?.note ?? ""} className="min-h-11 py-2" placeholder="Includes freight to Pune, 7 days lead time" /></Field>
      <Field label="Valid until"><Input name="quote_until" type="date" defaultValue={current?.until ?? ""} /></Field>
      <SubmitButton size="sm">{current?.amount ? "Update quote" : "Send quote"}</SubmitButton>
    </form>
  );
}

export function DeleteOffer({ id }: { id: number }) {
  const router = useRouter();
  const [state, action] = useActionState(deleteOfferAction, undefined);
  useActionToast(state, () => router.push("/engine/offers"));
  return (
    <form action={action} onSubmit={(e) => { if (!window.confirm("Delete this for good?")) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton variant="danger" size="sm">Delete</SubmitButton>
    </form>
  );
}

/** Choose how the business sells. Changes which tools the Engine shows. */
export function ModelPicker({ models, primary }: { models: ModelKey[]; primary: ModelKey }) {
  const router = useRouter();
  const [state, action] = useActionState(saveModelsAction, undefined);
  useActionToast(state, () => router.refresh());
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {MODELS.map((m) => (
          <label key={m.key} className="flex cursor-pointer gap-3 rounded-2xl border border-line p-3.5 has-[:checked]:border-brand has-[:checked]:bg-brand-50">
            <input type="checkbox" name="models" value={m.key} defaultChecked={models.includes(m.key)} className="mt-1 size-4 accent-brand" />
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold">{m.label}</span>
              <span className="block text-[12.5px] text-muted">{m.blurb}</span>
              <span className="mt-0.5 block text-[12px] text-faint">{m.examples}</span>
            </span>
          </label>
        ))}
      </div>
      <Field label="Main way you sell" hint="Your store page leads with this.">
        <select name="primary" defaultValue={primary} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[15px]">
          {MODELS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
      </Field>
      <SubmitButton>Save</SubmitButton>
    </form>
  );
}
