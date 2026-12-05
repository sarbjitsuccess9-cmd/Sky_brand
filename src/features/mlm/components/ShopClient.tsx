"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Gift, Minus, PackageCheck, Plus, ShoppingBag, Sparkles, Trash2, Wrench } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { placeMlmOrderAction, previewCouponAction, type MlmFormState } from "../actions";
import type { MlmProduct } from "../queries";

type Line = { id: number; qty: number };
type Me = { name: string; phone: string; address: string; city: string; state: string; pincode: string };

const KIND_ICON = { kit: Gift, combo: Sparkles, single: PackageCheck, service: Wrench } as Record<string, typeof Gift>;

/** MLM shop: products + a cart per shop kind (kept in this browser) + checkout drawer. */
export function ShopClient({ kind, products, me }: { kind: "mlm" | "repurchase"; products: MlmProduct[]; me: Me }) {
  const key = `sky-mlm-cart-${kind}`;
  const [cart, setCart] = useState<Line[]>([]);
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState(false);
  const [payment, setPayment] = useState<"online" | "cod">("online");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const [state, action, pending] = useActionState<MlmFormState, FormData>(placeMlmOrderAction, undefined);

  useEffect(() => {
    try {
      setCart(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {}
  }, [key]);
  const save = (next: Line[]) => {
    setCart(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };
  useEffect(() => {
    if (state?.ok && state.orderId) {
      save([]);
      router.push(`/network/orders/${state.orderId}?placed=1`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const lines = cart.filter((l) => byId.has(l.id)).map((l) => ({ ...l, p: byId.get(l.id)! }));
  const total = lines.reduce((t, l) => t + l.p.price * l.qty, 0);
  const commission = lines.reduce((t, l) => t + l.p.commission * l.qty, 0);
  const payable = Math.max(0, total - (coupon?.discount ?? 0));
  const add = (p: MlmProduct, step = 1) => {
    const cur = cart.find((l) => l.id === p.id);
    const min = kind === "repurchase" ? p.moq : 1;
    if (!cur) return save([...cart, { id: p.id, qty: Math.max(min, step) }]);
    const qty = cur.qty + step;
    save(qty < min ? cart.filter((l) => l.id !== p.id) : cart.map((l) => (l.id === p.id ? { ...l, qty } : l)));
  };

  if (!products.length)
    return <p className="rounded-3xl border border-white/10 bg-white/5 p-10 text-center text-white/60">No products here yet — the Sky team is adding kits and combos. Check back soon.</p>;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {products.map((p) => {
          const inCart = cart.find((l) => l.id === p.id);
          const Icon = KIND_ICON[p.kind ?? "single"] ?? PackageCheck;
          return (
            <article key={p.id} className="group flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] transition hover:-translate-y-1 hover:border-glow/40">
              <div className="relative aspect-square overflow-hidden bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt="" loading="lazy" className="size-full object-cover transition duration-700 group-hover:scale-105" />
                <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                  {p.joining && <span className="rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-[10px] font-bold text-ink">Joining pack</span>}
                  {kind === "mlm" && p.kind && (
                    <span className="flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold capitalize backdrop-blur">
                      <Icon className="size-3" /> {p.kind}
                    </span>
                  )}
                  {kind === "repurchase" && <span className="rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold backdrop-blur">MOQ {p.moq}</span>}
                </div>
              </div>
              <div className="flex flex-1 flex-col p-3.5">
                <p className="line-clamp-2 text-[14px] font-semibold leading-snug">{p.name}</p>
                <p className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-display text-lg font-bold">{formatINR(p.price)}</span>
                  {p.mrp > p.price && <span className="text-[12px] text-white/40 line-through">{formatINR(p.mrp)}</span>}
                </p>
                {kind === "mlm" && (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-full bg-glow/15 px-2 py-0.5 text-glow">Binary ₹{p.commission}</span>
                    {p.directBonus > 0 && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-300">Direct ₹{p.directBonus}</span>}
                    {p.spill > 0 && <span className="rounded-full bg-[#a78bfa]/20 px-2 py-0.5 text-[#c4b5fd]">Spill ₹{p.spill}</span>}
                  </div>
                )}
                <div className="mt-auto pt-3">
                  {inCart ? (
                    <div className="flex items-center justify-between rounded-full bg-white/10 p-1">
                      <button onClick={() => add(p, kind === "repurchase" ? -1 : -1)} className="grid size-8 place-items-center rounded-full hover:bg-white/15" aria-label="Less">
                        <Minus className="size-4" />
                      </button>
                      <span className="text-[14px] font-bold tabular-nums">{inCart.qty}</span>
                      <button onClick={() => add(p, 1)} className="grid size-8 place-items-center rounded-full hover:bg-white/15" aria-label="More">
                        <Plus className="size-4" />
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => add(p, kind === "repurchase" ? p.moq : 1)} className="h-10 w-full rounded-full bg-white text-[13px] font-bold text-ink transition hover:bg-glow active:scale-95">
                      {kind === "repurchase" ? `Add ${p.moq} units` : "Add to cart"}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {lines.length > 0 && (
        <div className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-full border border-white/15 bg-[#0b1226]/95 p-2 pl-5 shadow-2xl backdrop-blur-xl lg:bottom-6">
          <ShoppingBag className="size-5 text-glow" />
          <div className="min-w-0 flex-1 text-[13px]">
            <p className="font-bold">
              {lines.reduce((t, l) => t + l.qty, 0)} items · {formatINR(total)}
            </p>
            {commission > 0 && <p className="text-white/55">Adds ₹{commission} to your uplines&apos; legs when it counts for a team</p>}
          </div>
          <button onClick={() => setOpen(true)} className="h-11 rounded-full bg-gradient-to-r from-brand to-glow px-6 text-[14px] font-bold">
            Checkout
          </button>
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title={kind === "mlm" ? "Your network order" : "Repurchase order"}>
        <form action={action} className="space-y-4 p-5 text-ink">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="items" value={JSON.stringify(lines.map((l) => ({ id: l.id, qty: l.qty })))} />
          <input type="hidden" name="deliverTo" value={other ? "other" : "self"} />
          <input type="hidden" name="payment" value={payment} />
          <input type="hidden" name="coupon" value={coupon?.code ?? ""} />
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {lines.map((l) => (
              <li key={l.id} className="flex items-center gap-3 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={l.p.image} alt="" className="size-12 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{l.p.name}</p>
                  <p className="text-[12px] text-muted">
                    {l.qty} × {formatINR(l.p.price)}
                  </p>
                </div>
                <button type="button" onClick={() => save(cart.filter((c) => c.id !== l.id))} className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist" aria-label="Remove">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <label className="flex items-center justify-between rounded-2xl bg-mist p-3 text-[14px] font-semibold">
            Send it to someone else
            <LiquidToggle checked={other} onChange={setOther} label="Send it to someone else" />
          </label>
          <p className="-mt-2 rounded-xl bg-brand-50 p-3 text-[12.5px] text-brand-700">
            {other ? "A team order: its binary value is added to your uplines' legs once it's paid." : "A personal purchase: you get the order and tracking, but it adds no team volume or commission."}
          </p>
          <div>
            <div className="flex gap-2">
              <input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Coupon code" className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[14px] uppercase outline-none focus:border-brand" />
              <button type="button" className="h-11 rounded-xl bg-ink px-4 text-[13px] font-bold text-white" onClick={async () => {
                const r = await previewCouponAction(couponInput, "products", total);
                setCoupon(r.ok ? { code: couponInput, discount: r.discount } : null);
                setCouponMsg({ ok: r.ok, text: r.message });
              }}>Apply</button>
            </div>
            {couponMsg && <p className={cn("mt-1.5 text-[12.5px] font-medium", couponMsg.ok ? "text-ok" : "text-sale")}>{couponMsg.text}</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2" key={other ? "other" : "self"}>
            <F name="name" label="Receiver's name" value={other ? "" : me.name} />
            <F name="phone" label="Receiver's mobile" value={other ? "" : me.phone} type="tel" />
            <div className="sm:col-span-2">
              <F name="address" label="Address" value={other ? "" : me.address} />
            </div>
            <F name="city" label="City" value={other ? "" : me.city} />
            <F name="state" label="State" value={other ? "" : me.state} />
            <F name="pincode" label="Pincode" value={other ? "" : me.pincode} inputMode="numeric" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["online", "cod"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPayment(m)}
                className={cn("rounded-2xl border p-3 text-left text-[13px] font-semibold transition", payment === m ? "border-brand bg-brand-50 text-brand" : "border-line")}
              >
                {m === "online" ? "Pay online (UPI / card)" : "Cash on delivery"}
                <span className="block text-[11.5px] font-normal text-muted">{m === "online" ? "Commission credits as soon as it's paid" : "Commission credits when payment is collected"}</span>
              </button>
            ))}
          </div>
          {state?.error && <p className="rounded-xl bg-sale/10 p-3 text-[13px] font-medium text-sale">{state.error}</p>}
          <button disabled={pending || !lines.length} className="h-12 w-full rounded-full bg-ink text-[15px] font-bold text-white transition hover:bg-brand disabled:opacity-50">
            {pending ? "Placing your order…" : `Place order · ${formatINR(payable)}`}
          </button>
        </form>
      </Sheet>
    </>
  );
}

function F({ name, label, value, type = "text", inputMode }: { name: string; label: string; value: string; type?: string; inputMode?: "numeric" }) {
  return (
    <label className="block text-[12px] font-semibold text-muted">
      {label}
      <input name={name} type={type} inputMode={inputMode} defaultValue={value} required className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] font-normal text-ink outline-none focus:border-brand" />
    </label>
  );
}
