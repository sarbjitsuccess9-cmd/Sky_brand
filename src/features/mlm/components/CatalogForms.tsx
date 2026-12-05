"use client";

import { useActionState, useState } from "react";
import { Sheet } from "@/components/ui/Interactive";
import { PayButton } from "@/features/payments/components/PayButton";
import { cn } from "@/lib/utils";
import { previewCouponAction } from "../actions";
import { orderFranchiseAction, requestServiceAction, type CatState } from "../catalogActions";

const inp = "mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] font-normal text-ink outline-none focus:border-brand";

function CouponField({ scope, subtotal }: { scope: "services" | "franchise"; subtotal: number }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div>
      <div className="flex gap-2">
        <input name="coupon" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code (optional)" className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[14px] uppercase text-ink outline-none focus:border-brand" />
        <button type="button" disabled={!subtotal} className="h-11 rounded-xl bg-ink px-4 text-[13px] font-bold text-white disabled:opacity-40" onClick={async () => { const r = await previewCouponAction(code, scope, subtotal); setMsg({ ok: r.ok, text: r.message }); }}>Check</button>
      </div>
      {msg && <p className={cn("mt-1.5 text-[12.5px] font-medium", msg.ok ? "text-ok" : "text-sale")}>{msg.text}</p>}
    </div>
  );
}

function Result({ s }: { s: CatState }) {
  if (!s) return null;
  if (s.error) return <p className="rounded-xl bg-sale/10 p-3 text-[13px] font-medium text-sale">{s.error}</p>;
  return (
    <div className="space-y-3 rounded-xl bg-ok/10 p-3 text-[13.5px] font-medium text-ok">
      <p>{s.message}</p>
      {s.payRef && s.amount ? <PayButton input={{ purpose: "mlm_order", refId: s.payRef, amount: s.amount, description: s.title ?? "Sky network" }} label={`Pay ₹${s.amount.toLocaleString("en-IN")}`} /> : null}
    </div>
  );
}

/** "Order / request" button + side panel for one service. */
export function ServiceRequest({ id, name, price, phone }: { id: number; name: string; price: number | null; phone: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<CatState, FormData>(requestServiceAction, undefined);
  return (
    <>
      <button onClick={() => setOpen(true)} className="h-11 w-full rounded-full bg-white text-[14px] font-bold text-ink transition hover:bg-glow active:scale-95">{price ? "Order this service" : "Get a quote"}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={name}>
        <form action={action} className="space-y-3.5 p-5 text-ink">
          <input type="hidden" name="id" value={id} />
          <label className="block text-[12px] font-semibold text-muted">Your mobile<input name="phone" defaultValue={phone} required inputMode="tel" className={inp} /></label>
          <label className="block text-[12px] font-semibold text-muted">What do you need? (optional)<textarea name="note" rows={3} className={`${inp} h-auto py-2`} /></label>
          {price ? <CouponField scope="services" subtotal={price} /> : null}
          <Result s={state} />
          {!state?.ok && <button disabled={pending} className="h-12 w-full rounded-full bg-ink text-[15px] font-bold text-white hover:bg-brand disabled:opacity-50">{pending ? "Sending…" : price ? `Continue · ₹${price.toLocaleString("en-IN")}` : "Request my quote"}</button>}
        </form>
      </Sheet>
    </>
  );
}

/** Franchise model or inventory pack order form. */
export function FranchiseOrder({ kind, id, name, price, me }: { kind: "model" | "inventory"; id: number; name: string; price: number; me: { phone: string; address: string; city: string; state: string } }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [state, action, pending] = useActionState<CatState, FormData>(orderFranchiseAction, undefined);
  const subtotal = price * (kind === "model" ? 1 : qty);
  return (
    <>
      <button onClick={() => setOpen(true)} className="h-11 w-full rounded-full bg-white text-[14px] font-bold text-ink transition hover:bg-glow active:scale-95">{kind === "model" ? "Apply for this franchise" : "Buy this pack"}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={name}>
        <form action={action} className="space-y-3.5 p-5 text-ink">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          {kind === "inventory" && <label className="block text-[12px] font-semibold text-muted">Quantity<input name="qty" type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className={inp} /></label>}
          <label className="block text-[12px] font-semibold text-muted">Mobile<input name="phone" defaultValue={me.phone} required inputMode="tel" className={inp} /></label>
          <label className="block text-[12px] font-semibold text-muted">{kind === "model" ? "Outlet address" : "Delivery address"}<input name="address" defaultValue={me.address} required className={inp} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[12px] font-semibold text-muted">City<input name="city" defaultValue={me.city} required className={inp} /></label>
            <label className="block text-[12px] font-semibold text-muted">State<input name="state" defaultValue={me.state} required className={inp} /></label>
          </div>
          <CouponField scope="franchise" subtotal={subtotal} />
          <Result s={state} />
          {!state?.ok && <button disabled={pending} className="h-12 w-full rounded-full bg-ink text-[15px] font-bold text-white hover:bg-brand disabled:opacity-50">{pending ? "Placing…" : `Continue · ₹${subtotal.toLocaleString("en-IN")}`}</button>}
        </form>
      </Sheet>
    </>
  );
}

export function PayRequest({ refId, amount, title }: { refId: string; amount: number; title: string }) {
  return <PayButton input={{ purpose: "mlm_order", refId, amount, description: title }} label={`Pay ₹${amount.toLocaleString("en-IN")}`} size="sm" variant="light" />;
}
