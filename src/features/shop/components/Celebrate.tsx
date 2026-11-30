"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { useCart } from "@/features/cart/CartProvider";
import { saveCoupon } from "./useRepricedCart";

const COLORS = ["#1463ff", "#22d3ee", "#ffb020", "#12b76a", "#85adff", "#ffffff"];

/** Clears the cart after a successful order and throws a short burst of confetti. */
export function Celebrate() {
  const { clear, ready } = useCart();
  const [pieces, setPieces] = useState<{ x: number; r: number; d: number; c: string; s: number; w: number }[]>([]);

  useEffect(() => {
    if (!ready) return;
    clear();
    saveCoupon("");
  }, [ready, clear]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPieces(Array.from({ length: 70 }, (_, i) => ({ x: Math.random() * 100, r: Math.random() * 720 - 360, d: 1.6 + Math.random() * 1.8, c: COLORS[i % COLORS.length]!, s: 6 + Math.random() * 8, w: Math.random() * 0.4 })));
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <motion.span
          key={i}
          className="absolute top-0 block rounded-sm"
          style={{ left: `${p.x}%`, width: p.s, height: p.s * 0.45, background: p.c }}
          initial={{ y: -40, rotate: 0, opacity: 1 }}
          animate={{ y: "105vh", rotate: p.r, opacity: [1, 1, 0] }}
          transition={{ duration: p.d, delay: p.w, ease: [0.2, 0.6, 0.4, 1] }}
        />
      ))}
    </div>
  );
}
