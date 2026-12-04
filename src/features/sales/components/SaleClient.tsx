"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { joinSaleAction, withdrawEntryAction } from "../actions";
import type { SaleResult } from "../result";

function useResultToast(state: SaleResult) {
  const { toast } = useToast();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state?.at || state.at === seen.current) return;
    seen.current = state.at;
    toast(state.ok ? { kind: "success", title: state.message ?? "Done" } : { kind: "error", title: "Couldn't do that", body: state.error });
  }, [state, toast]);
}

const btn = (v: "engine" | "seller", kind: "primary" | "ghost") =>
  v === "seller" ? cn("ph-btn ph-btn-sm", kind === "primary" ? "ph-btn-primary" : "ph-btn-ghost") : cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-95", kind === "primary" ? "bg-brand text-white hover:bg-brand-600" : "text-muted hover:bg-mist hover:text-sale");

/** One product row inside a sale: sale price + "Join". */
export function JoinRow({ saleId, product, suggested, variant }: { saleId: number; product: { id: number; name: string; price: string; image: string }; suggested: number; variant: "engine" | "seller" }) {
  const [state, run, pending] = useActionState(joinSaleAction, undefined);
  useResultToast(state);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3 py-2.5">
      <input type="hidden" name="saleId" value={saleId} />
      <input type="hidden" name="productId" value={product.id} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={product.image} alt="" className="size-11 rounded-xl bg-mist object-cover" loading="lazy" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-[13.5px] font-semibold">{product.name}</p>
        <p className="text-[12px] opacity-70">Now ₹{product.price}</p>
      </div>
      <label className="flex items-center gap-1.5 text-[12.5px]">
        <span className="opacity-70">Sale price ₹</span>
        <input name="salePrice" inputMode="decimal" defaultValue={suggested || ""} required className={cn(variant === "seller" ? "ph-input" : "h-9 rounded-lg border border-line bg-white px-2.5 text-[14px] outline-none focus:border-brand", "w-24")} aria-label={`Sale price for ${product.name}`} />
      </label>
      <button type="submit" disabled={pending} className={btn(variant, "primary")}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Join sale
      </button>
    </form>
  );
}

export function WithdrawButton({ entryId, variant }: { entryId: number; variant: "engine" | "seller" }) {
  const [state, run, pending] = useActionState(withdrawEntryAction, undefined);
  useResultToast(state);
  return (
    <form action={run}>
      <input type="hidden" name="entryId" value={entryId} />
      <button type="submit" disabled={pending} className={btn(variant, "ghost")} aria-label="Remove from sale">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Remove
      </button>
    </form>
  );
}
