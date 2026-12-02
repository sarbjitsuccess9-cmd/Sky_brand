"use client";

import { useActionState } from "react";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { updateReturnAction } from "../actions";
import { RETURN_LABEL, RETURN_NEXT, type ReturnStatus } from "../constants";

export function ReturnActions({ id, status, refund }: { id: number; status: ReturnStatus; refund: number }) {
  const [state, action] = useActionState(updateReturnAction, undefined);
  useActionToast(state);
  const next = RETURN_NEXT[status];
  if (!next.length) return null;
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="block w-28">
        <span className="ph-label">Refund ₹</span>
        <input name="refund_amount" inputMode="decimal" defaultValue={String(refund)} className="ph-input !h-8" />
      </label>
      <label className="block min-w-[10rem] flex-1">
        <span className="ph-label">Note to buyer</span>
        <input name="seller_note" maxLength={1000} className="ph-input !h-8" placeholder="Optional" />
      </label>
      {next.map((n) => (
        <SubmitBtn key={n} name="status" value={n} size="sm" variant={n === "rejected" ? "soft-danger" : n === "refunded" ? "primary" : "soft-primary"}>
          {n === "refunded" ? "Refund & restock" : RETURN_LABEL[n]}
        </SubmitBtn>
      ))}
    </form>
  );
}
