"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { AlertTriangle, Banknote, CheckCircle2, Clock, CreditCard, Gift, Lock, MapPin, Moon, ShoppingBag, Sun, Trash2, Zap } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { placeOrderAction, verifyRazorpayAction } from "@/features/orders/actions";
import { useToast } from "@/components/ui/Toast";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Bits";
import { Field, FormError, Input, Select } from "@/components/ui/Form";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { INDIAN_STATES } from "../india";
import { useRepricedCart } from "./useRepricedCart";
import { OrderSummary } from "./OrderSummary";

type Prefill = { name: string; email: string; phone: string; address: string };

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };
  }
}

const SLOTS = [
  { v: "standard", label: "Standard", sub: "2–5 days · free over ₹999", icon: Clock, fee: 0 },
  { v: "morning", label: "Morning", sub: "8 am – 12 pm", icon: Sun, fee: 0 },
  { v: "evening", label: "Evening", sub: "5 pm – 9 pm", icon: Moon, fee: 0 },
  { v: "express", label: "Express", sub: "Same / next day · metros", icon: Zap, fee: 99 },
] as const;

export function CheckoutForm({ prefill, razorpay, signedIn }: { prefill: Prefill; razorpay: boolean; signedIn: boolean }) {
  const [state, action, pending] = useActionState(placeOrderAction, undefined);
  // The delivery city/state reprice the cart live: seller courier rules + delivery areas (see orders/pricing.ts).
  const [addr, setAddr] = useState({ state: state?.fields?.state ?? "", city: state?.fields?.city ?? "" });
  const { cart, priced, loading, coupon, setCoupon } = useRepricedCart(addr.state ? addr : null);
  const [gift, setGift] = useState(state?.fields?.gift === "1");
  const [slot, setSlot] = useState<(typeof SLOTS)[number]["v"]>("standard");
  const [payment, setPayment] = useState<"cod" | "razorpay">("cod");
  const [paying, setPaying] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const fe = state?.fieldErrors ?? {};
  const extra = SLOTS.find((s) => s.v === slot)?.fee ?? 0;

  // Razorpay hand-off after the order row is created
  useEffect(() => {
    const rp = state?.razorpay;
    if (!rp) return;
    const open = () => {
      if (!window.Razorpay) return;
      setPaying(true);
      const r = new window.Razorpay({
        key: rp.key,
        order_id: rp.orderId,
        amount: rp.amount,
        currency: "INR",
        name: "Sky Brand",
        description: `Order ${rp.code}`,
        prefill: { name: rp.name, email: rp.email, contact: rp.phone },
        theme: { color: "#1463ff" },
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await verifyRazorpayAction({ code: rp.code, orderId: resp.razorpay_order_id, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
          if (v.ok) router.push(`/checkout/success?code=${encodeURIComponent(rp.code)}`);
          else toast({ kind: "error", title: "Payment not verified", body: v.error });
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            toast({ kind: "info", title: "Payment not completed", body: `Your order ${rp.code} is saved. You can pay on delivery or try again from your account.` });
          },
        },
      });
      r.open();
    };
    if (window.Razorpay) open();
    else {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = open;
      document.body.appendChild(s);
    }
  }, [state?.razorpay, router, toast]);

  if (cart.ready && cart.items.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="size-6" />}
        title="Nothing to check out yet"
        body="Your cart is empty. Find something you'll love and come back here."
        action={<ButtonLink href="/shop" arrow>Start shopping</ButtonLink>}
      />
    );
  }

  const [line1 = "", ...rest] = prefill.address.split(",").map((s) => s.trim());
  const v = state?.fields;
  return (
    <form action={action} className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
      <input type="hidden" name="items" value={JSON.stringify(cart.items.map((i) => ({ id: i.id, qty: i.qty })))} />
      <input type="hidden" name="coupon" value={coupon} />
      <input type="hidden" name="slot" value={slot} />
      <input type="hidden" name="payment" value={payment} />
      <input type="hidden" name="gift" value={gift ? "1" : "0"} />

      <div className="space-y-5">
        <FormError message={state?.error} />
        {!signedIn && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-[13px]">
            <span>Checking out as a guest. Sign in to track orders in your account.</span>
            <Link href="/login?next=/checkout" className="font-semibold text-brand">Sign in →</Link>
          </div>
        )}

        <Section n={1} title="Delivery address" icon={<MapPin className="size-4" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="co-name" error={fe.name}>
              <Input id="co-name" name="name" autoComplete="name" defaultValue={v?.name ?? prefill.name} required />
            </Field>
            <Field label="Mobile number" htmlFor="co-phone" error={fe.phone} hint="For delivery updates">
              <Input id="co-phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel" defaultValue={v?.phone ?? prefill.phone} placeholder="98xxxxxxxx" required />
            </Field>
            <Field label="Email" htmlFor="co-email" error={fe.email} className="sm:col-span-2">
              <Input id="co-email" name="email" type="email" autoComplete="email" defaultValue={v?.email ?? prefill.email} required />
            </Field>
            <Field label="House / flat, street" htmlFor="co-l1" error={fe.line1} className="sm:col-span-2">
              <Input id="co-l1" name="line1" autoComplete="address-line1" defaultValue={v?.line1 ?? line1} required />
            </Field>
            <Field label="Area / landmark (optional)" htmlFor="co-l2" className="sm:col-span-2">
              <Input id="co-l2" name="line2" autoComplete="address-line2" defaultValue={v?.line2 ?? rest.slice(0, -2).join(", ")} />
            </Field>
            <Field label="City" htmlFor="co-city" error={fe.city}>
              <Input id="co-city" name="city" autoComplete="address-level2" defaultValue={v?.city} required onChange={(e) => setAddr((a) => ({ ...a, city: e.target.value }))} />
            </Field>
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <Field label="State" htmlFor="co-state" error={fe.state}>
                <Select id="co-state" name="state" autoComplete="address-level1" required defaultValue={v?.state ?? ""} key={v?.state ?? "s"} onChange={(e) => setAddr((a) => ({ ...a, state: e.target.value }))}>
                  <option value="" disabled>Choose</option>
                  {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                </Select>
              </Field>
              <Field label="Pincode" htmlFor="co-pin" error={fe.pincode}>
                <Input id="co-pin" name="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={v?.pincode} required />
              </Field>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-line p-4">
            <label className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand"><Gift className="size-4" /></span>
                <span>
                  <span className="block text-[14px] font-semibold">Deliver to someone else</span>
                  <span className="block text-[12px] text-muted">A gift, your shop or a customer — we&apos;ll call them for delivery, and send updates to you.</span>
                </span>
              </span>
              <LiquidToggle checked={gift} onChange={setGift} label="Deliver to someone else" />
            </label>
            {gift && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Recipient's name" htmlFor="co-rname" error={fe.r_name}>
                  <Input id="co-rname" name="r_name" defaultValue={v?.r_name} placeholder="Who receives it" required />
                </Field>
                <Field label="Recipient's mobile" htmlFor="co-rphone" error={fe.r_phone}>
                  <Input id="co-rphone" name="r_phone" type="tel" inputMode="numeric" defaultValue={v?.r_phone} placeholder="98xxxxxxxx" required />
                </Field>
                <p className="text-[12px] text-muted sm:col-span-2">The address above is where it will be delivered. Your name, email and number stay on the order and invoice.</p>
              </div>
            )}
          </div>
        </Section>

        <Section n={2} title="Delivery slot" icon={<Clock className="size-4" />}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {SLOTS.map((s) => (
              <button
                type="button"
                key={s.v}
                onClick={() => setSlot(s.v)}
                aria-pressed={slot === s.v}
                className={cn("relative rounded-2xl border p-3.5 text-left transition", slot === s.v ? "border-brand bg-brand-50 ring-4 ring-brand/10" : "border-line hover:border-ink/30")}
              >
                <s.icon className={cn("size-5", slot === s.v ? "text-brand" : "text-muted")} />
                <p className="mt-2 text-sm font-semibold">{s.label}{s.fee ? ` · +₹${s.fee}` : ""}</p>
                <p className="text-[12px] text-muted">{s.sub}</p>
                {slot === s.v && <CheckCircle2 className="absolute right-3 top-3 size-4 text-brand" />}
              </button>
            ))}
          </div>
        </Section>

        <Section n={3} title="Payment" icon={<CreditCard className="size-4" />}>
          <div className="grid gap-3 sm:grid-cols-2">
            <PayCard on={payment === "cod"} onClick={() => setPayment("cod")} icon={<Banknote className="size-5" />} title="Cash on Delivery" sub="Pay by cash or UPI when it arrives" />
            {razorpay ? (
              <PayCard on={payment === "razorpay"} onClick={() => setPayment("razorpay")} icon={<CreditCard className="size-5" />} title="UPI, cards & net-banking" sub="Secured by Razorpay" />
            ) : (
              <div className="rounded-2xl border border-dashed border-line p-4 text-[13px] text-muted">
                <p className="font-semibold text-ink">Online payment</p>
                <p>UPI and cards are coming soon. Cash on Delivery is available on every order today.</p>
              </div>
            )}
          </div>
        </Section>
      </div>

      <div className="lg:sticky lg:top-[184px]">
        {priced?.blocked && (
          <div className="mb-4 rounded-3xl border border-sale/30 bg-sale/5 p-4">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-sale">
              <AlertTriangle className="size-4" /> Fix these to place your order
            </p>
            <ul className="mt-3 space-y-2.5">
              {priced.lines.filter((l) => l.blocked).map((l) => (
                <li key={l.id} className="flex items-center gap-3 text-[13px]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{l.name}</span>
                    <span className="text-[12px] text-muted">{l.blocked === "region" ? `${l.seller} doesn't deliver to ${addr.city || addr.state}.` : `Bulk product · minimum ${l.moq} units.`}</span>
                  </span>
                  {l.blocked === "moq" && l.stock >= l.moq && (
                    <button type="button" onClick={() => cart.setQty(l.id, l.moq)} className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-brand">
                      Make it {l.moq}
                    </button>
                  )}
                  <button type="button" onClick={() => cart.remove(l.id)} className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-semibold text-sale hover:bg-sale/10">
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <OrderSummary priced={priced} loading={loading} coupon={coupon} onCoupon={setCoupon} extra={extra} extraLabel="Express delivery">
          <ul className="mb-5 max-h-56 space-y-3 overflow-y-auto pr-1">
            {(priced?.lines ?? []).filter((l) => l.available).map((l) => (
              <li key={l.id} className="flex items-center gap-3">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-mist">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.image} alt="" className="size-full object-cover" />
                  <span className="absolute -right-0 -top-0 grid size-5 place-items-center rounded-bl-lg bg-ink text-[10px] font-bold text-white">{l.qty}</span>
                </span>
                <span className="line-clamp-2 flex-1 text-[13px] font-medium">{l.name}</span>
                <span className="text-[13px] font-semibold tabular-nums">{formatINR(l.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <Button type="submit" size="lg" className="w-full" disabled={pending || paying || loading || !priced?.itemCount || priced.blocked}>
            <Lock className="size-4" />
            {pending ? "Placing your order…" : paying ? "Waiting for payment…" : `Place order · ${formatINR((priced?.total ?? 0) + extra)}`}
          </Button>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
            By placing this order you agree to our <Link href="/support#terms" className="underline">terms</Link> and{" "}
            <Link href="/support#returns" className="underline">returns policy</Link>.
          </p>
        </OrderSummary>
      </div>
    </form>
  );
}

function Section({ n, title, icon, children }: { n: number; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-white p-5 sm:p-6">
      <h2 className="mb-5 flex items-center gap-3 font-display text-lg font-bold">
        <span className="grid size-8 place-items-center rounded-full bg-ink text-[13px] text-white">{n}</span>
        {title}
        <span className="ml-auto text-muted">{icon}</span>
      </h2>
      {children}
    </section>
  );
}

function PayCard({ on, onClick, icon, title, sub }: { on: boolean; onClick: () => void; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn("relative flex items-start gap-3 rounded-2xl border p-4 text-left transition", on ? "border-brand bg-brand-50 ring-4 ring-brand/10" : "border-line hover:border-ink/30")}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", on ? "bg-brand text-white" : "bg-mist text-ink")}>{icon}</span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="text-[12px] text-muted">{sub}</span>
      </span>
      {on && <CheckCircle2 className="absolute right-3 top-3 size-4 text-brand" />}
    </button>
  );
}
