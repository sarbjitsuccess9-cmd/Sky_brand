"use client";

import { useActionState, useState } from "react";
import { statusLabel } from "@/features/orders/status";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { advanceOrderAction } from "../actions";
import { createReturnAction } from "../../returns/actions";
import { RETURN_REASONS } from "../../returns/constants";

const VERB: Record<number, string> = { 1: "Confirm order", 2: "Mark packed", 3: "Mark shipped", 4: "Mark delivered", 5: "Cancel order", 6: "Mark returned" };

/** Next-step buttons for an order. Shipping asks for the courier tracking number. */
export function OrderActions({ code, next }: { code: string; next: number[] }) {
  const [state, action] = useActionState(advanceOrderAction, undefined);
  useActionToast(state);
  const [to, setTo] = useState<number | null>(null);
  if (next.length === 0) return <p className="ph-muted text-[13px]">This order is closed — nothing more to do.</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={code} />
      {(to === 3 || (to === null && next.includes(3) && next.length === 1)) && (
        <label className="block">
          <span className="ph-label">Courier tracking number</span>
          <input name="tracking_id" required maxLength={50} className="ph-input" placeholder="e.g. DTDC Z12345678" />
        </label>
      )}
      <label className="block">
        <span className="ph-label">Note (optional)</span>
        <input name="note" maxLength={500} className="ph-input" placeholder="Visible in the order timeline" />
      </label>
      <div className="flex flex-wrap gap-2">
        {next.map((n) => (
          <span key={n} onClickCapture={() => setTo(n)}>
            <SubmitBtn name="to" value={String(n)} variant={n === 5 || n === 6 ? "soft-danger" : "primary"} confirm={n === 5 ? "Cancel this order? Units go back into stock." : undefined}>
              {VERB[n] ?? statusLabel(n)}
            </SubmitBtn>
          </span>
        ))}
      </div>
    </form>
  );
}

/** Record a return for one of the seller's items. */
export function CreateReturnForm({ items }: { items: { id: number; product_name: string; quantity: number }[] }) {
  const [state, action] = useActionState(createReturnAction, undefined);
  useActionToast(state);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="block sm:col-span-2">
        <span className="ph-label">Item</span>
        <select name="order_item_id" className="ph-input" required>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.product_name} (×{i.quantity})
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="ph-label">Quantity</span>
        <input name="quantity" type="number" min={1} defaultValue={1} className="ph-input" />
      </label>
      <label className="block">
        <span className="ph-label">Reason</span>
        <select name="reason" className="ph-input">
          {RETURN_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="block sm:col-span-2">
        <span className="ph-label">Details</span>
        <input name="details" maxLength={1000} className="ph-input" placeholder="What the buyer told you" />
      </label>
      <div className="sm:col-span-2">
        <SubmitBtn variant="soft-warning" size="sm">Open a return</SubmitBtn>
      </div>
    </form>
  );
}
