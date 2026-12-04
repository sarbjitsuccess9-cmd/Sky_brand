"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarClock, Heart, MapPin, Minus, Plus, Share2, ShoppingBag, Zap } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type P = { id: number; name: string; price: number; regular: number; image: string; seller: string; stock: number; moq?: number; channel?: string };

const METRO = ["11", "40", "41", "56", "60", "70", "50", "38", "30", "12", "20", "42"];

function estimate(pin: string): { ok: boolean; text: string } {
  if (!/^[1-8]\d{5}$/.test(pin)) return { ok: false, text: "Enter a valid 6-digit pincode." };
  const days = METRO.includes(pin.slice(0, 2)) ? 1 : ["1", "2", "3", "4", "5", "6"].includes(pin[0]!) ? 3 : 5;
  const d = new Date();
  d.setDate(d.getDate() + days);
  const when = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  return { ok: true, text: days === 1 ? `Same/next-day delivery available · by ${when}` : `Delivery by ${when}` };
}

export function BuyBox({ p }: { p: P }) {
  const { add, wishlist, toggleWish } = useCart();
  const { toast } = useToast();
  const router = useRouter();
  // Bulk (B2B) products start at — and can't go below — their minimum order quantity.
  const moq = p.channel === "b2b" ? Math.max(1, p.moq ?? 1) : 1;
  const [qty, setQty] = useState(moq);
  const [pin, setPin] = useState("");
  const [eta, setEta] = useState<{ ok: boolean; text: string } | null>(null);
  const out = p.stock <= 0 || p.stock < moq;
  const max = moq > 1 ? Math.max(moq, Math.min(9999, p.stock)) : Math.max(1, Math.min(10, p.stock));
  const wished = wishlist.includes(p.id);

  const addToCart = (go?: boolean) => {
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
      /* user cancelled */
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 items-center rounded-full border border-line bg-white">
          <button onClick={() => setQty((q) => Math.max(moq, q - 1))} className="grid size-12 place-items-center text-ink disabled:opacity-30" disabled={qty <= moq || out} aria-label="Decrease quantity">
            <Minus className="size-4" />
          </button>
          {moq > 1 ? (
            <input
              aria-label="Quantity"
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(Math.min(max, Math.max(0, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 0))))}
              onBlur={() => setQty((q) => Math.min(max, Math.max(moq, q)))}
              className="w-16 bg-transparent text-center font-semibold tabular-nums outline-none"
            />
          ) : (
            <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{qty}</span>
          )}
          <button onClick={() => setQty((q) => Math.min(max, q + 1))} className="grid size-12 place-items-center text-ink disabled:opacity-30" disabled={qty >= max || out} aria-label="Increase quantity">
            <Plus className="size-4" />
          </button>
        </div>
        <p className={cn("text-[13px] font-medium", out ? "text-sale" : p.stock < 20 ? "text-warn" : "text-ok")}>
          {out ? "Out of stock" : p.stock < 20 ? `Only ${p.stock} left — order soon` : "In stock · ready to ship"}
        </p>
      </div>
      {moq > 1 && (
        <p className="rounded-2xl bg-mist px-4 py-3 text-[13px]">
          <b>Bulk product</b> · minimum order {moq} units. GST invoice for your business on every order.
        </p>
      )}
      {p.channel === "mlm_special" && (
        <p className="rounded-2xl bg-gradient-to-r from-brand-50 to-white px-4 py-3 text-[13px]">
          <b className="text-brand">Earns MLM commission</b> · network members get commission on this product from their Sky Network account.
        </p>
      )}

      <div className="hidden gap-3 sm:grid sm:grid-cols-[1fr_1fr_auto_auto]">
        <button disabled={out} onClick={() => addToCart()} className="group flex h-13 items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-semibold text-white transition hover:bg-night-3 active:scale-[0.98] disabled:opacity-40">
          <ShoppingBag className="size-5 transition group-hover:-rotate-6" /> Add to cart
        </button>
        <button disabled={out} onClick={() => addToCart(true)} className="flex h-13 items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-semibold text-white shadow-[0_12px_30px_-10px_rgb(20_99_255/0.8)] transition hover:bg-brand-600 hover:shadow-glow active:scale-[0.98] disabled:opacity-40">
          <Zap className="size-5" /> Buy now
        </button>
        <button onClick={() => toggleWish(p.id)} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} className="grid size-13 place-items-center rounded-full border border-line transition hover:border-sale hover:text-sale">
          <Heart className={cn("size-5", wished && "fill-sale text-sale")} />
        </button>
        <button onClick={share} aria-label="Share" className="grid size-13 place-items-center rounded-full border border-line transition hover:border-ink">
          <Share2 className="size-5" />
        </button>
      </div>

      <div className="rounded-2xl border border-line p-4">
        <p className="flex items-center gap-2 text-[13px] font-semibold"><MapPin className="size-4 text-brand" /> Check delivery</p>
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setEta(estimate(pin));
          }}
        >
          <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="Enter pincode" aria-label="Pincode" className="h-10 flex-1 rounded-full border border-line px-4 text-sm outline-none focus:border-brand" />
          <button className="h-10 rounded-full bg-mist px-4 text-[13px] font-semibold hover:bg-mist-2">Check</button>
        </form>
        {eta && (
          <p className={cn("mt-2 flex items-center gap-1.5 text-[13px]", eta.ok ? "text-ok" : "text-sale")}>
            <CalendarClock className="size-4" /> {eta.text}
          </p>
        )}
      </div>

      {/* Sticky phone bar (sits above the app tab bar) */}
      <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-40 border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur-xl sm:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-extrabold leading-none">{formatINR(p.price * qty)}</p>
            {p.regular > p.price && <p className="text-[11px] text-faint line-through">{formatINR(p.regular * qty)}</p>}
          </div>
          <button onClick={() => toggleWish(p.id)} aria-label="Wishlist" className="grid size-11 place-items-center rounded-full border border-line">
            <Heart className={cn("size-5", wished && "fill-sale text-sale")} />
          </button>
          <button disabled={out} onClick={() => addToCart()} className="h-11 rounded-full bg-ink px-4 text-[13px] font-semibold text-white disabled:opacity-40">Add</button>
          <button disabled={out} onClick={() => addToCart(true)} className="h-11 rounded-full bg-brand px-4 text-[13px] font-semibold text-white disabled:opacity-40">Buy now</button>
        </div>
      </div>
    </div>
  );
}
