"use client";

import { useState } from "react";
import { Loader2, Tag, Truck, X } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PricedCart } from "@/features/orders/pricing";

/** Money breakdown used by cart and checkout. */
export function OrderSummary({
  priced,
  loading,
  coupon,
  onCoupon,
  extra = 0,
  extraLabel,
  children,
}: {
  priced: PricedCart | null;
  loading: boolean;
  coupon: string;
  onCoupon: (c: string) => void;
  extra?: number;
  extraLabel?: string;
  children?: React.ReactNode;
}) {
  const [code, setCode] = useState("");
  const p = priced;
  const left = p ? Math.max(0, p.freeShippingOver - p.subtotal) : 0;
  const pct = p && p.freeShippingOver ? Math.min(100, (p.subtotal / p.freeShippingOver) * 100) : 0;

  return (
    <div className="rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Order summary</h2>
        {loading && <Loader2 className="size-4 animate-spin text-brand" aria-label="Updating prices" />}
      </div>

      {p && p.subtotal > 0 && (
        <div className="mt-4 rounded-2xl bg-mist p-3.5">
          <p className="flex items-center gap-2 text-[13px] font-medium">
            <Truck className={cn("size-4", left === 0 ? "text-ok" : "text-brand")} />
            {left === 0 ? "You've unlocked free delivery 🎉" : <>Add <b>{formatINR(left)}</b> more for free delivery</>}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full bg-gradient-to-r from-brand to-glow transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <dl className="mt-5 space-y-2.5 text-[14px]">
        <Row label={`Price (${p?.itemCount ?? 0} item${p?.itemCount === 1 ? "" : "s"})`} value={formatINR(p?.mrpTotal ?? 0)} />
        {p && p.savings > 0 && <Row label="Discount" value={`− ${formatINR(p.savings)}`} tone="ok" />}
        {p && p.couponDiscount > 0 && <Row label={`Coupon ${p.coupon}`} value={`− ${formatINR(p.couponDiscount)}`} tone="ok" />}
        <Row label="Delivery" value={p?.shipping ? formatINR(p.shipping) : "Free"} tone={p?.shipping ? undefined : "ok"} />
        {extra > 0 && <Row label={extraLabel ?? "Extra"} value={formatINR(extra)} />}
      </dl>
      <div className="mt-4 flex items-baseline justify-between border-t border-dashed border-line pt-4">
        <span className="font-semibold">Total</span>
        <span className="font-display text-2xl font-extrabold tabular-nums">{formatINR((p?.total ?? 0) + extra)}</span>
      </div>
      {p && p.savings + p.couponDiscount > 0 && (
        <p className="mt-2 rounded-xl bg-ok/10 px-3 py-2 text-center text-[13px] font-semibold text-ok">
          You save {formatINR(p.savings + p.couponDiscount)} on this order
        </p>
      )}

      <div className="mt-5">
        {coupon && p?.coupon ? (
          <div className="flex items-center justify-between rounded-xl border border-ok/30 bg-ok/5 px-3 py-2.5 text-[13px]">
            <span className="flex items-center gap-2 font-semibold text-ok"><Tag className="size-4" /> {p.coupon} applied</span>
            <button onClick={() => onCoupon("")} aria-label="Remove coupon" className="text-muted hover:text-ink"><X className="size-4" /></button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onCoupon(code);
                }
              }}
              placeholder="Coupon code (try SKYFIRST)"
              aria-label="Coupon code"
              className="h-11 flex-1 rounded-xl border border-line px-3.5 font-mono text-[13px] uppercase outline-none focus:border-brand"
            />
            <button type="button" onClick={() => onCoupon(code)} className="h-11 rounded-xl bg-ink px-4 text-[13px] font-semibold text-white hover:bg-brand">Apply</button>
          </div>
        )}
        {coupon && p?.couponError && <p className="mt-2 text-[12px] text-sale">{p.couponError}</p>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "ok" }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("font-medium tabular-nums", tone === "ok" && "text-ok")}>{value}</dd>
    </div>
  );
}
