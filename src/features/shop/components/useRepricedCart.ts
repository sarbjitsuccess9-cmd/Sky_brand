"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/features/cart/CartProvider";
import { repriceCartAction } from "@/features/orders/actions";
import type { PricedCart } from "@/features/orders/pricing";

const COUPON_KEY = "sky_coupon";

export function readCoupon(): string {
  try {
    return sessionStorage.getItem(COUPON_KEY) ?? "";
  } catch {
    return "";
  }
}
export function saveCoupon(code: string) {
  try {
    if (code) sessionStorage.setItem(COUPON_KEY, code);
    else sessionStorage.removeItem(COUPON_KEY);
  } catch {
    /* ignore */
  }
}

/** Keeps a server-priced copy of the browser cart (live prices, stock, coupon, shipping).
 *  Pass the checkout address (`dest`) to apply seller courier rules and delivery areas. */
export function useRepricedCart(dest?: { state: string; city: string } | null) {
  const cart = useCart();
  const [coupon, setCouponState] = useState("");
  const [priced, setPriced] = useState<PricedCart | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  useEffect(() => {
    // PX: a link like /cart?coupon=SAVE10 pre-fills the code (the server still validates it).
    let fromLink = "";
    try {
      fromLink = (new URLSearchParams(window.location.search).get("coupon") ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);
    } catch {
      /* ignore */
    }
    if (fromLink) saveCoupon(fromLink);
    setCouponState(fromLink || readCoupon());
  }, []);

  const key = JSON.stringify(cart.items.map((i) => [i.id, i.qty])) + "|" + coupon + "|" + (dest?.state ?? "") + "|" + (dest?.city ?? "").trim().toLowerCase();
  useEffect(() => {
    if (!cart.ready) return;
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await repriceCartAction(cart.items.map((i) => ({ id: i.id, qty: i.qty })), coupon || null, dest?.state ? dest : null);
        if (my === seq.current) setPriced(res);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, dest ? 350 : 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cart.ready]);

  const setCoupon = (c: string) => {
    const v = c.trim().toUpperCase();
    setCouponState(v);
    saveCoupon(v);
  };

  return { cart, priced, loading, coupon, setCoupon };
}
