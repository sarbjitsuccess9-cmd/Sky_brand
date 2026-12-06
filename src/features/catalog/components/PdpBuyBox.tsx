"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Banknote, CalendarClock, CreditCard, Heart, Loader2, MapPin, Minus, Plus, Share2, ShoppingBag, Smartphone, Tag, Truck, Zap } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import { discountPercent, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { checkDeliveryAction } from "../actions";
import type { DeliveryResult } from "../delivery";

export type PdpProduct = {
  id: number;
  name: string;
  price: number;
  regular: number;
  image: string;
  seller: string;
  stock: number;
  moq: number; // 1 unless a B2B product
  channel: string;
  taxPercent: number;
  deliveryFree: boolean;
  variants: { name: string; values: string[] }[];
};

const PIN_KEY = "sky_pin";

/** Price + options + quantity + delivery check + actions. Phones get a sticky bottom bar above the app tab bar (safe-area aware). */
export function PdpBuyBox({ p, razorpay, billing, saleNote }: { p: PdpProduct; razorpay: boolean; billing: string | null; saleNote?: React.ReactNode }) {
  const { add, wishlist, toggleWish } = useCart();
  const { toast } = useToast();
  const router = useRouter();
  const out = p.stock <= 0 || p.stock < p.moq;
  const max = p.moq > 1 ? Math.max(p.moq, Math.min(9999, p.stock)) : Math.max(1, Math.min(10, p.stock));
  const [qty, setQty] = useState(p.moq);
  const [pin, setPin] = useState("");
  const [res, setRes] = useState<DeliveryResult | null>(null);
  const [checking, startCheck] = useTransition();
  const wished = wishlist.includes(p.id);
  const off = discountPercent(p.price, p.regular);
  const gst = p.taxPercent > 0 ? p.price - p.price / (1 + p.taxPercent / 100) : 0;
  const total = p.price * qty;

  const check = (value: string) => {
    if (!/^\d{6}$/.test(value)) {
      setRes({ ok: false, state: null, deliverable: "no", charge: 0, freeOver: null, free: false, etaDays: 0, text: "Enter a valid 6-digit pincode.", cod: false });
      return;
    }
    startCheck(async () => {
      setRes(await checkDeliveryAction(p.id, value));
      try {
        localStorage.setItem(PIN_KEY, value);
      } catch {}
    });
  };
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PIN_KEY);
      if (saved && /^\d{6}$/.test(saved)) {
        setPin(saved);
        check(saved);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id]);

  const addToCart = (go?: boolean) => {
    if (res && res.deliverable === "no" && res.state) {
      toast({ kind: "error", title: "Not delivered to your pincode", body: res.text });
      return;
    }
    add({ id: p.id, name: p.name, price: p.price, image: p.image, seller: p.seller }, qty);
    if (go) router.push("/checkout");
    else
      toast({
        kind: "success",
        title: `${qty} × added to cart`,
        body: p.name,
        actions: [
          { label: "View cart", onClick: () => router.push("/cart") },
          { label: "Keep shopping", onClick: () => {} },
        ],
      });
  };
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast({ kind: "info", title: "Link copied", body: "Share it with someone who'd love it." });
      }
    } catch {
      /* cancelled */
    }
  };
  const Btn = "flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-40";

  return (
    <div className="space-y-4">
      {/* Price */}
      <div className="rounded-3xl bg-mist p-5">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <span className="font-display text-4xl font-extrabold leading-none tracking-tight tabular-nums">{formatINR(p.price)}</span>
          {p.regular > p.price && (
            <>
              <span className="pb-0.5 text-[16px] text-faint line-through tabular-nums">{formatINR(p.regular)}</span>
              <span className="mb-0.5 rounded-md bg-sale px-2 py-0.5 text-[12px] font-bold text-white">{off}% off</span>
            </>
          )}
        </div>
        {billing && <p className="mt-1.5 inline-flex rounded-full bg-brand-50 px-3 py-1 text-[12px] font-semibold text-brand-700">{billing}</p>}
        <p className="mt-2 text-[12px] text-muted">
          Inclusive of all taxes{gst > 0 ? ` · includes GST ${formatINR(Math.round(gst * 100) / 100)} (${p.taxPercent}%)` : ""} · GST invoice with every order
        </p>
        {p.regular > p.price && <p className="mt-1 text-[12px] font-semibold text-ok">You save {formatINR(p.regular - p.price)} per unit</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {saleNote}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium shadow-card">
            <Tag className="size-3.5 text-brand" /> Extra 10% off with <b className="font-mono">SKYFIRST</b>
          </span>
          {p.price >= 3000 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium shadow-card">No-cost EMI from {formatINR(Math.ceil(p.price / 6))}/mo</span>
          )}
        </div>
      </div>

      {/* Options (informational: the cart orders the listed product) */}
      {p.variants.length > 0 && (
        <div className="space-y-2.5">
          {p.variants.map((v) => (
            <div key={v.name}>
              <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-faint">{v.name}</p>
              <div className="flex flex-wrap gap-2">
                {v.values.map((x) => (
                  <span key={x} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[13px] font-medium">{x}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quantity */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 items-center rounded-full border border-line bg-white">
          <button onClick={() => setQty((q) => Math.max(p.moq, q - 1))} disabled={qty <= p.moq || out} className="grid size-12 place-items-center disabled:opacity-30" aria-label="Decrease quantity">
            <Minus className="size-4" />
          </button>
          {p.moq > 1 ? (
            <input
              aria-label="Quantity"
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(Math.min(max, Math.max(0, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 0))))}
              onBlur={() => setQty((q) => Math.min(max, Math.max(p.moq, q)))}
              className="w-16 bg-transparent text-center font-semibold tabular-nums outline-none"
            />
          ) : (
            <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{qty}</span>
          )}
          <button onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max || out} className="grid size-12 place-items-center disabled:opacity-30" aria-label="Increase quantity">
            <Plus className="size-4" />
          </button>
        </div>
        <p className={cn("text-[13px] font-medium", out ? "text-sale" : p.stock < 20 ? "text-warn" : "text-ok")}>
          {out ? "Out of stock" : p.stock < 20 ? `Only ${p.stock} left — order soon` : "In stock · ready to ship"}
        </p>
      </div>
      {p.moq > 1 && (
        <p className="rounded-2xl bg-mist px-4 py-3 text-[13px]">
          <b>Bulk product</b> · minimum order {p.moq} units · {qty} units = <b>{formatINR(total)}</b>
        </p>
      )}

      {/* Actions (desktop; phones use the sticky bar) */}
      <div className="hidden gap-3 sm:grid sm:grid-cols-[1fr_1fr_auto_auto]">
        <button disabled={out} onClick={() => addToCart()} className={cn(Btn, "bg-ink text-white hover:bg-night-3")}>
          <ShoppingBag className="size-5" /> Add to cart
        </button>
        <button disabled={out} onClick={() => addToCart(true)} className={cn(Btn, "bg-brand text-white shadow-[0_12px_30px_-10px_rgb(20_99_255/0.8)] hover:bg-brand-600")}>
          <Zap className="size-5" /> Buy now
        </button>
        <button onClick={() => toggleWish(p.id)} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} className="grid size-12 place-items-center rounded-full border border-line transition hover:border-sale hover:text-sale">
          <Heart className={cn("size-5", wished && "fill-sale text-sale")} />
        </button>
        <button onClick={share} aria-label="Share" className="grid size-12 place-items-center rounded-full border border-line transition hover:border-ink">
          <Share2 className="size-5" />
        </button>
      </div>

      {/* Delivery */}
      <div className="rounded-2xl border border-line p-4">
        <p className="flex items-center gap-2 text-[13px] font-semibold"><MapPin className="size-4 text-brand" /> Check delivery</p>
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            check(pin);
          }}
        >
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="Enter pincode"
            aria-label="Pincode"
            className="h-11 flex-1 rounded-full border border-line px-4 text-[15px] outline-none focus:border-brand"
          />
          <button className="inline-flex h-11 min-w-20 items-center justify-center rounded-full bg-ink px-5 text-[13px] font-semibold text-white hover:bg-brand">
            {checking ? <Loader2 className="size-4 animate-spin" /> : "Check"}
          </button>
        </form>
        <div aria-live="polite" className="min-h-6">
          {res && (
            <div className="mt-2.5 space-y-1 text-[13px]">
              <p className={cn("flex items-start gap-1.5 font-medium", res.ok ? "text-ok" : "text-sale")}>
                <CalendarClock className="mt-0.5 size-4 shrink-0" /> {res.text}
              </p>
              {res.ok && (
                <p className="flex items-center gap-1.5 text-muted">
                  <Truck className="size-4 shrink-0" />
                  {res.free ? "Free delivery" : `Delivery ${formatINR(res.charge)}`}
                  {!res.free && res.freeOver !== null ? ` · free over ${formatINR(res.freeOver)}` : ""}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3 text-[12px] font-medium">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5"><Banknote className="size-3.5 text-ok" /> Cash on Delivery</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5">
            <Smartphone className="size-3.5 text-brand" /> {razorpay ? "UPI · cards · net-banking" : "UPI on delivery"}
          </span>
          {razorpay && <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5"><CreditCard className="size-3.5 text-brand" /> Secured by Razorpay</span>}
        </div>
      </div>

      {/* Sticky phone bar — above the app tab bar, respects the safe area */}
      <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-40 border-t border-line bg-white/95 px-3 py-2.5 backdrop-blur-xl sm:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 pl-1">
            <p className="font-display text-lg font-extrabold leading-none tabular-nums">{formatINR(total)}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted">{p.moq > 1 ? `${qty} units · MOQ ${p.moq}` : p.regular > p.price ? `${off}% off · ${formatINR(p.regular * qty)}` : "Incl. GST"}</p>
          </div>
          <button onClick={() => toggleWish(p.id)} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} className="grid size-11 shrink-0 place-items-center rounded-full border border-line">
            <Heart className={cn("size-5", wished && "fill-sale text-sale")} />
          </button>
          <button disabled={out} onClick={() => addToCart()} className={cn(Btn, "h-11 min-w-[104px] bg-ink px-4 text-[14px] text-white")}>
            <ShoppingBag className="size-4" /> Add
          </button>
          <button disabled={out} onClick={() => addToCart(true)} className={cn(Btn, "h-11 min-w-[104px] bg-brand px-4 text-[14px] text-white")}>
            <Zap className="size-4" /> Buy now
          </button>
        </div>
      </div>
    </div>
  );
}
