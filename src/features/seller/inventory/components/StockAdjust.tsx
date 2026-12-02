"use client";

import { useActionState, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { adjustStockAction } from "../../products/actions";

/** Inline stock editor: +/- buttons or type an exact count. */
export function StockAdjust({ id, stock }: { id: number; stock: number }) {
  const [state, action] = useActionState(adjustStockAction, undefined);
  useActionToast(state);
  const [qty, setQty] = useState(String(stock));
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="mode" value="set" />
      <button type="button" onClick={() => setQty((q) => String(Math.max(0, (Number(q) || 0) - 1)))} className="ph-btn ph-btn-phoenix ph-btn-sm ph-btn-icon" aria-label="One less">
        <Minus className="size-3.5" />
      </button>
      <input name="qty" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className="ph-input !h-8 w-20 text-center tabular-nums" aria-label="Units in stock" />
      <button type="button" onClick={() => setQty((q) => String((Number(q) || 0) + 1))} className="ph-btn ph-btn-phoenix ph-btn-sm ph-btn-icon" aria-label="One more">
        <Plus className="size-3.5" />
      </button>
      {Number(qty) !== stock && <SubmitBtn size="sm">Save</SubmitBtn>}
    </form>
  );
}
