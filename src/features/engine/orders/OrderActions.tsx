"use client";

import { useActionState, useState } from "react";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { advanceOrderAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";
import { cn } from "@/lib/utils";

const COPY: Record<number, { label: string; hint: string; danger?: boolean }> = {
  1: { label: "Confirm order", hint: "Tell the customer you've got it." },
  2: { label: "Mark packed", hint: "Boxed and ready for pickup." },
  3: { label: "Mark shipped", hint: "Handed to the courier — add tracking." },
  4: { label: "Mark delivered", hint: "Customer has received it." },
  5: { label: "Cancel order", hint: "Refund is triggered for prepaid orders.", danger: true },
  6: { label: "Record a return", hint: "Item came back to you.", danger: true },
};

export function OrderActions({ code, next, tracking }: { code: string; next: number[]; tracking: string | null }) {
  const [to, setTo] = useState<number | null>(next.find((n) => n !== 5 && n !== 6) ?? next[0] ?? null);
  const [state, action] = useActionState(advanceOrderAction, undefined);
  useActionToast(state);
  if (!next.length) return <p className="text-[13px] text-muted">This order is closed — nothing left to do.</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="to" value={to ?? ""} />
      <FormError message={state?.error} />
      <div className="grid gap-2">
        {next.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setTo(n)}
            className={cn(
              "rounded-xl border p-3 text-left transition",
              to === n ? (COPY[n]?.danger ? "border-sale bg-sale/5" : "border-brand bg-brand-50") : "border-line hover:border-ink/30",
            )}
          >
            <span className={cn("block text-[14px] font-semibold", COPY[n]?.danger && "text-sale")}>{COPY[n]?.label}</span>
            <span className="text-[12px] text-muted">{COPY[n]?.hint}</span>
          </button>
        ))}
      </div>
      {to === 3 && (
        <Field label="Courier tracking number" htmlFor="o-track">
          <Input id="o-track" name="tracking_id" defaultValue={tracking ?? ""} placeholder="e.g. DLV1234567890" required />
        </Field>
      )}
      <Field label="Note (optional)" htmlFor="o-note">
        <Textarea id="o-note" name="note" rows={2} placeholder="Visible in the order history." />
      </Field>
      <SubmitButton className="w-full" variant={to && COPY[to]?.danger ? "danger" : "primary"}>
        {to ? COPY[to]?.label : "Update"}
      </SubmitButton>
    </form>
  );
}
