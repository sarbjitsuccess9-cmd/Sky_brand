"use client";

import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { BadgeCheck, Megaphone, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { track } from "./beacon";
import type { HighlightLabel } from "../types";

const STYLE: Record<HighlightLabel, string> = {
  Sponsored: "bg-white/95 text-ink ring-1 ring-ink/10",
  Featured: "bg-brand text-white",
  "Sky Brand": "bg-gradient-to-r from-brand to-glow text-white",
};
const ICON = { Sponsored: Megaphone, Featured: BadgeCheck, "Sky Brand": Sparkles } as const;

export function LabelChip({ label, className }: { label: HighlightLabel; className?: string }) {
  const I = ICON[label];
  return (
    <span className={cn("pointer-events-none inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] sm:px-2 sm:text-[10.5px] font-bold shadow-card backdrop-blur", STYLE[label], className)}>
      <I className="hidden size-3 sm:block" aria-hidden /> {label}
    </span>
  );
}

/**
 * Wraps a card that was placed because of a highlight / Sky boost / plan: shows the honest label and records
 * one impression (when it scrolls into view) and clicks for paid highlights.
 */
export function Promoted({ label, highlightId, children, className }: { label: HighlightLabel | null | undefined; highlightId?: number | null; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!label || !highlightId || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          track({ t: "imp", hid: highlightId });
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [label, highlightId]);
  if (!label) return <div className={className}>{children}</div>;
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35 }}
      className={cn("relative h-full", className)}
      onClickCapture={() => highlightId && track({ t: "clk", hid: highlightId }, false)}
    >
      {children}
      <LabelChip label={label} className="absolute left-1/2 top-2 z-10 -translate-x-1/2" />
    </motion.div>
  );
}
