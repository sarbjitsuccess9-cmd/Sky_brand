"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Heart, Lock, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Bits";
import { formatINR, idSlug } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useRepricedCart } from "./useRepricedCart";
import { OrderSummary } from "./OrderSummary";

export function CartView() {
  const { cart, priced, loading, coupon, setCoupon } = useRepricedCart();

  if (cart.ready && cart.items.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="size-6" />}
        title="Your cart is waiting for something good"
        body="Explore today's rush-hour deals or pick up where you left off in your wishlist."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink href="/shop/deals" arrow>Shop today&apos;s deals</ButtonLink>
            <ButtonLink href="/account/wishlist" variant="outline">Open wishlist</ButtonLink>
          </div>
        }
      />
    );
  }

  const line = (id: number) => priced?.lines.find((l) => l.id === id);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
      <div className="space-y-3">
        {priced && priced.issues.length > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn/5 p-4 text-[13px] text-[#9a5b00]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <ul className="space-y-0.5">{priced.issues.map((i) => <li key={i}>{i}</li>)}</ul>
          </div>
        )}
        <AnimatePresence initial={false}>
          {cart.items.map((it) => {
            const l = line(it.id);
            const price = l?.price ?? it.price;
            const out = l && !l.available;
            const wished = cart.wishlist.includes(it.id);
            return (
              <motion.article
                key={it.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -40, height: 0, marginTop: 0 }}
                className={cn("flex gap-4 rounded-3xl border border-line bg-white p-3.5 sm:p-4", out && "opacity-60")}
              >
                <Link href={`/shop/p/${idSlug(it.id, it.name)}`} className="size-24 shrink-0 overflow-hidden rounded-2xl bg-mist sm:size-28">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l?.image ?? it.image} alt={it.name} className="size-full object-cover" loading="lazy" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider text-faint">{l?.seller ?? it.seller}</p>
                      <Link href={`/shop/p/${idSlug(it.id, it.name)}`} className="line-clamp-2 font-semibold leading-snug hover:text-brand">{it.name}</Link>
                      {l?.issue && <span className="mt-1 inline-block rounded-md bg-warn/10 px-2 py-0.5 text-[11px] font-semibold text-[#9a5b00]">{l.issue}</span>}
                      {l?.blocked === "moq" && l.stock >= l.moq && (
                        <button onClick={() => cart.setQty(it.id, l.moq)} className="ml-2 mt-1 inline-block rounded-md bg-ink px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-brand">
                          Make it {l.moq}
                        </button>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-display text-lg font-bold tabular-nums">{formatINR(price * it.qty)}</p>
                      {l && l.regular > l.price && <p className="text-[12px] text-faint line-through tabular-nums">{formatINR(l.regular * it.qty)}</p>}
                    </div>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    <div className="flex h-9 items-center rounded-full border border-line">
                      <button onClick={() => cart.setQty(it.id, it.qty - 1)} className="grid size-9 place-items-center" aria-label="Decrease quantity"><Minus className="size-3.5" /></button>
                      <span className="w-7 text-center text-sm font-semibold tabular-nums">{it.qty}</span>
                      <button onClick={() => cart.setQty(it.id, it.qty + 1)} disabled={l ? it.qty >= l.stock : false} className="grid size-9 place-items-center disabled:opacity-30" aria-label="Increase quantity"><Plus className="size-3.5" /></button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => cart.toggleWish(it.id)} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-muted hover:bg-mist hover:text-ink">
                        <Heart className={cn("size-4", wished && "fill-sale text-sale")} /> <span className="hidden sm:inline">{wished ? "Saved" : "Save"}</span>
                      </button>
                      <button onClick={() => cart.remove(it.id)} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-muted hover:bg-sale/5 hover:text-sale">
                        <Trash2 className="size-4" /> <span className="hidden sm:inline">Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
        <div className="flex flex-wrap items-center gap-4 px-1 pt-2 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-ok" /> Prices checked live with every seller</span>
          <span className="flex items-center gap-1.5"><Lock className="size-4 text-ok" /> Secure checkout</span>
        </div>
      </div>

      <div className="lg:sticky lg:top-[184px]">
        <OrderSummary priced={priced} loading={loading} coupon={coupon} onCoupon={setCoupon}>
          <ButtonLink href="/checkout" size="lg" arrow className={cn("w-full", (!priced || priced.itemCount === 0) && "pointer-events-none opacity-50")}>
            Proceed to checkout
          </ButtonLink>
          <p className="mt-3 text-center text-[12px] text-muted">Cash on Delivery available · 7-day easy returns</p>
        </OrderSummary>
      </div>

      {/* Sticky phone bar */}
      <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-40 border-t border-line bg-white/95 px-4 py-2.5 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <p className="text-[11px] text-muted">Total</p>
            <p className="font-display text-xl font-extrabold leading-none tabular-nums">{formatINR(priced?.total ?? cart.subtotal)}</p>
          </div>
          <ButtonLink href="/checkout" arrow className={cn((!priced || priced.itemCount === 0) && "pointer-events-none opacity-50")}>Checkout</ButtonLink>
        </div>
      </div>
    </div>
  );
}
