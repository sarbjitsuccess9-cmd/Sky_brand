"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// Cart + wishlist live in the browser (localStorage) so guests can shop without an account.
// Checkout re-reads every price from MySQL before creating the order, so these numbers are display-only.

// Bulk (B2B) products have minimum order quantities, so a line can hold up to 9,999 units; stock still caps it at checkout.
const MAX_QTY = 9999;

export type CartItem = { id: number; name: string; price: number; image: string; qty: number; seller?: string };

type CartCtx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  ready: boolean;
  add: (item: Omit<CartItem, "qty">, qty?: number) => void;
  setQty: (id: number, qty: number) => void;
  remove: (id: number) => void;
  clear: () => void;
  wishlist: number[];
  toggleWish: (id: number) => void;
};

const Ctx = createContext<CartCtx | null>(null);
const CART_KEY = "sky_cart_v1";
const WISH_KEY = "sky_wish_v1";

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<number[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setItems(load(CART_KEY, []));
    setWishlist(load(WISH_KEY, []));
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_KEY) setItems(load(CART_KEY, []));
      if (e.key === WISH_KEY) setWishlist(load(WISH_KEY, []));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
      localStorage.setItem(WISH_KEY, JSON.stringify(wishlist));
    } catch {
      /* storage full or blocked — cart still works for this tab */
    }
  }, [items, wishlist, ready]);

  const add = useCallback((item: Omit<CartItem, "qty">, qty = 1) => {
    setItems((xs) => {
      const hit = xs.find((x) => x.id === item.id);
      if (hit) return xs.map((x) => (x.id === item.id ? { ...x, qty: Math.min(MAX_QTY, x.qty + qty) } : x));
      return [...xs, { ...item, qty: Math.min(MAX_QTY, Math.max(1, qty)) }];
    });
  }, []);
  const setQty = useCallback((id: number, qty: number) => {
    setItems((xs) => (qty <= 0 ? xs.filter((x) => x.id !== id) : xs.map((x) => (x.id === id ? { ...x, qty: Math.min(MAX_QTY, qty) } : x))));
  }, []);
  const remove = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  const toggleWish = useCallback((id: number) => setWishlist((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id])), []);

  const value = useMemo<CartCtx>(
    () => ({
      items,
      ready,
      count: items.reduce((n, x) => n + x.qty, 0),
      subtotal: items.reduce((n, x) => n + x.qty * x.price, 0),
      add,
      setQty,
      remove,
      clear,
      wishlist,
      toggleWish,
    }),
    [items, ready, add, setQty, remove, clear, wishlist, toggleWish],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside <CartProvider>");
  return c;
}
