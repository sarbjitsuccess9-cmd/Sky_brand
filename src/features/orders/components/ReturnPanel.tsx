"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, Undo2 } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requestReturnAction } from "../actions";

export type ReturnItem = {
  order_item_id: number;
  product_name: string;
  seller_name: string | null;
  quantity: number;
  price: number;
  image_path: string | null;
  can_return: boolean;
  reason_blocked: string | null;
  last_day: string | null;
  window_days: number;
};

const REASONS = [
  ["damaged", "Arrived damaged"],
  ["wrong_item", "Wrong item sent"],
  ["not_as_described", "Not as described"],
  ["size_fit", "Size or fit"],
  ["quality", "Quality not as expected"],
  ["changed_mind", "Changed my mind"],
  ["other", "Something else"],
] as const;

/** "Return items" button + sheet on /account/orders/[code]. Creates seller_returns rows via requestReturnAction. */
export function ReturnPanel({ code, items }: { code: string; items: ReturnItem[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [state, action, pending] = useActionState(requestReturnAction, undefined);
  const router = useRouter();
  const { toast } = useToast();
  const eligible = items.filter((i) => i.can_return);

  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      setPicked([]);
      toast({ kind: "success", title: "Return requested", body: state.message });
      router.refresh();
    }
  }, [state, router, toast]);

  if (!items.length) return null;
  const nextClose = eligible.map((i) => i.last_day).filter(Boolean).sort()[0];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-mist px-4 py-3">
        <p className="text-[13px] text-muted">
          {eligible.length
            ? `Not happy with something? You can return it${nextClose ? ` until ${formatDate(nextClose, { day: "numeric", month: "short" })}` : ""}.`
            : items[0]?.reason_blocked ?? "Returns aren't available for this order."}
        </p>
        {eligible.length > 0 && (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Undo2 className="size-4" /> Return items
          </Button>
        )}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Return items">
        <form action={action} className="space-y-5 p-5">
          <input type="hidden" name="code" value={code} />
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold">What are you returning?</legend>
            <ul className="space-y-2">
              {items.map((i) => {
                const on = picked.includes(i.order_item_id);
                return (
                  <li key={i.order_item_id} className={cn("rounded-2xl border p-3", on ? "border-brand bg-brand-50" : "border-line", !i.can_return && "opacity-55")}>
                    <label className="flex cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        name={`item_${i.order_item_id}`}
                        value="1"
                        disabled={!i.can_return}
                        checked={on}
                        onChange={(e) => setPicked((xs) => (e.target.checked ? [...xs, i.order_item_id] : xs.filter((x) => x !== i.order_item_id)))}
                        className="size-4 accent-brand"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">{i.product_name}</span>
                        <span className="block text-[12px] text-muted">
                          {i.can_return ? `${i.seller_name ?? "Sky Brand"} · ${formatINR(i.price)} × ${i.quantity} · ${i.window_days}-day returns` : i.reason_blocked}
                        </span>
                      </span>
                    </label>
                    {on && i.quantity > 1 && (
                      <label className="mt-2 flex items-center justify-end gap-2 text-[12px] text-muted">
                        How many?
                        <select name={`qty_${i.order_item_id}`} defaultValue={i.quantity} className="h-8 rounded-lg border border-line bg-white px-2 text-[12px]">
                          {Array.from({ length: Math.min(i.quantity, 99) }, (_, k) => k + 1).map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>
          <label className="block text-[13px] font-semibold">
            Why?
            <select name="reason" required defaultValue="" className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] font-normal">
              <option value="" disabled>Choose a reason</option>
              {REASONS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block text-[13px] font-semibold">
            Tell the seller more (optional)
            <textarea name="details" rows={3} maxLength={1000} className="mt-1.5 w-full rounded-xl border border-line p-3 text-[14px] font-normal" placeholder="What went wrong? It helps the seller approve faster." />
          </label>
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line p-4 text-[13px]">
            <Camera className="size-5 text-brand" />
            <span className="flex-1">
              <span className="block font-semibold">Add photos</span>
              <span className="text-muted">Needed for damaged or wrong items · up to 4</span>
            </span>
            <input type="file" name="photos" accept="image/*" multiple className="max-w-[150px] text-[12px]" />
          </label>
          {state?.error && <p className="rounded-xl bg-sale/10 px-3 py-2 text-[13px] font-medium text-sale">{state.error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={pending || picked.length === 0}>
            <CheckCircle2 className="size-4" /> {pending ? "Sending your request…" : `Request return${picked.length > 1 ? ` (${picked.length} items)` : ""}`}
          </Button>
          <p className="text-center text-[12px] text-muted">The seller reviews it, we pick it up, and your refund follows once it reaches them.</p>
        </form>
      </Sheet>
    </>
  );
}
