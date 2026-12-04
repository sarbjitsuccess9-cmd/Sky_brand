"use client";

import { resolveImage } from "@/lib/media";

import { useActionState } from "react";
import { MapPin, PackageSearch } from "lucide-react";
import { trackOrderAction } from "@/features/orders/actions";
import { Button } from "@/components/ui/Button";
import { FormError, Input } from "@/components/ui/Form";
import { Badge } from "@/components/ui/Bits";
import { statusLabel, statusTone } from "@/features/orders/status";
import { formatDate, formatINR } from "@/lib/format";
import { TimelineClient } from "./TimelineClient";

export function TrackForm({ initialCode }: { initialCode?: string }) {
  const [state, action, pending] = useActionState(trackOrderAction, undefined);
  return (
    <div className="space-y-6">
      <form action={action} className="grid gap-3 rounded-3xl border border-line bg-white p-5 shadow-card sm:grid-cols-[1fr_1fr_auto] sm:p-6">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium">Order number</span>
          <Input name="code" placeholder="e.g. SKY-2701" defaultValue={initialCode} required className="font-mono uppercase" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium">Email or mobile used at checkout</span>
          <Input name="contact" placeholder="you@example.com or 98xxxxxxxx" required />
        </label>
        <div className="flex items-end">
          <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
            <PackageSearch className="size-5" /> {pending ? "Finding…" : "Track"}
          </Button>
        </div>
        <div className="sm:col-span-3"><FormError message={state?.error} /></div>
      </form>

      {state?.order && (
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[12px] text-muted">Placed {formatDate(state.order.date_created, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</p>
              <p className="mt-1 flex items-center gap-3 font-display text-2xl font-extrabold">
                <span className="font-mono">{state.order.code}</span>
                <Badge tone={statusTone(state.order.status)}>{statusLabel(state.order.status)}</Badge>
              </p>
              {state.city && <p className="mt-1 flex items-center gap-1 text-[13px] text-muted"><MapPin className="size-3.5" /> Delivering to {state.city}</p>}
            </div>
            <div className="text-right">
              <p className="font-display text-xl font-bold">{formatINR(state.order.total_amount)}</p>
              <p className="text-[12px] text-muted">{state.order.payment_method === "cod" ? "Cash on Delivery" : "Paid online"}</p>
            </div>
          </div>
          <div className="mt-8">
            <TimelineClient status={state.order.status} placedAt={state.order.date_created} log={state.log ?? []} />
          </div>
          {state.order.tracking_id && <p className="mt-6 rounded-xl bg-mist px-4 py-3 text-[13px]">Courier tracking number: <b className="font-mono">{state.order.tracking_id}</b></p>}
          <ul className="mt-6 flex flex-wrap gap-2">
            {(state.items ?? []).map((i) => (
              <li key={i.id} className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-[12px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={resolveImage(i.image_path)} alt="" className="size-7 rounded-full object-cover" />
                {i.product_name} × {i.quantity}
              </li>
            ))}
          </ul>
          {(state.returns ?? []).length > 0 && (
            <div className="mt-6 rounded-2xl border border-line p-4">
              <p className="text-[13px] font-semibold">Returns on this order</p>
              <ul className="mt-2 space-y-1.5">
                {state.returns!.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 text-[13px]">
                    <span className="min-w-0 truncate">{r.quantity} × {r.product_name}</span>
                    <Badge tone={r.status === "refunded" ? "ok" : r.status === "rejected" ? "sale" : r.status === "requested" ? "warn" : "brand"}>
                      {{ requested: "Requested", approved: "Approved", picked_up: "Picked up", refunded: "Refunded", rejected: "Declined" }[r.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
