"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ── Countdown: ticks to a target time (defaults to tonight 23:59:59) ─────────────────── */
export function Countdown({ to, className, dark }: { to?: string; className?: string; dark?: boolean }) {
  const target = useTarget(to);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, target - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [target]);
  const s = Math.floor((left ?? 0) / 1000);
  const parts = [
    ["Hours", Math.floor(s / 3600)],
    ["Mins", Math.floor((s % 3600) / 60)],
    ["Secs", s % 60],
  ] as const;
  return (
    <div className={cn("flex items-center gap-1.5", className)} aria-label="Time left">
      {parts.map(([label, v], i) => (
        <div key={label} className="flex items-center gap-1.5">
          <div className="text-center">
            <div className={cn("min-w-10 rounded-lg px-2 py-1 font-mono text-lg font-bold tabular-nums", dark ? "bg-white text-ink" : "bg-ink text-white")}>
              {left === null ? "--" : String(v).padStart(2, "0")}
            </div>
            <div className={cn("mt-0.5 text-[9px] uppercase tracking-wider", dark ? "text-white/60" : "text-muted")}>{label}</div>
          </div>
          {i < 2 && <span className={cn("-mt-4 font-bold", dark ? "text-white" : "text-ink")}>:</span>}
        </div>
      ))}
    </div>
  );
}
function useTarget(to?: string) {
  const [t] = useState(() => {
    if (to) return new Date(to).getTime();
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  });
  return t;
}

/* ── Carousel: Embla wrapper with arrows, dots and optional autoplay ─────────────────── */
export function Carousel({
  children,
  autoplay,
  loop = false,
  arrows = true,
  dots = false,
  className,
  slideClass = "basis-[78%] sm:basis-1/2 lg:basis-1/4",
  gap = "gap-4",
  dark,
}: {
  children: React.ReactNode[];
  autoplay?: number;
  loop?: boolean;
  arrows?: boolean;
  dots?: boolean;
  className?: string;
  slideClass?: string;
  gap?: string;
  dark?: boolean;
}) {
  const [ref, api] = useEmblaCarousel(
    { loop, align: "start", dragFree: false },
    autoplay ? [Autoplay({ delay: autoplay, stopOnInteraction: false, stopOnMouseEnter: true })] : [],
  );
  const [sel, setSel] = useState(0);
  const [count, setCount] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const onSelect = useCallback(() => {
    if (!api) return;
    setSel(api.selectedScrollSnap());
    setCanPrev(api.canScrollPrev());
    setCanNext(api.canScrollNext());
  }, [api]);
  useEffect(() => {
    if (!api) return;
    setCount(api.scrollSnapList().length);
    onSelect();
    api.on("select", onSelect).on("reInit", onSelect);
  }, [api, onSelect]);

  const arrowCls = cn(
    "absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full shadow-card transition hover:scale-105 disabled:opacity-0 md:grid",
    dark ? "bg-white/10 text-white backdrop-blur hover:bg-white/20" : "bg-white text-ink",
  );
  return (
    <div className={cn("relative", className)}>
      <div className="overflow-hidden" ref={ref}>
        <div className={cn("flex touch-pan-y", gap)}>
          {children.map((c, i) => (
            <div key={i} className={cn("min-w-0 shrink-0 grow-0", slideClass)}>
              {c}
            </div>
          ))}
        </div>
      </div>
      {arrows && (
        <>
          <button className={cn(arrowCls, "-left-4")} onClick={() => api?.scrollPrev()} disabled={!loop && !canPrev} aria-label="Previous">
            <ChevronLeft className="size-5" />
          </button>
          <button className={cn(arrowCls, "-right-4")} onClick={() => api?.scrollNext()} disabled={!loop && !canNext} aria-label="Next">
            <ChevronRight className="size-5" />
          </button>
        </>
      )}
      {dots && count > 1 && (
        <div className="mt-4 flex justify-center gap-1.5">
          {Array.from({ length: count }).map((_, i) => (
            <button
              key={i}
              onClick={() => api?.scrollTo(i)}
              aria-label={`Go to slide ${i + 1}`}
              className={cn("h-1.5 rounded-full transition-all", i === sel ? "w-6 bg-brand" : cn("w-1.5", dark ? "bg-white/30" : "bg-line"))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Sheet: bottom sheet on phones, side panel on desktop ─────────────────────────────── */
export function Sheet({
  open,
  onClose,
  title,
  side = "right",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  side?: "right" | "bottom";
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  // Portal to <body>: a parent with transform/filter/backdrop-blur (cards, motion wrappers) would trap position:fixed.
  const [mounted, setMounted] = useState(false);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(min-width: 640px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  if (!mounted) return null;
  const fromRight = side === "right" && wide; // desktop: slide in from the right; phones: bottom sheet
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[900]" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className={cn(
              "absolute flex flex-col bg-white shadow-lift",
              side === "right" ? "inset-x-0 bottom-0 max-h-[88vh] rounded-t-3xl sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[440px] sm:rounded-none" : "inset-x-0 bottom-0 max-h-[88vh] rounded-t-3xl",
            )}
            initial={fromRight ? { x: "100%" } : { y: "100%" }}
            animate={fromRight ? { x: 0 } : { y: 0 }}
            exit={fromRight ? { x: "100%" } : { y: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line sm:hidden" />
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-bold">{title}</h2>
              <button onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Close">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pb-safe">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ── Tabs: simple accessible tab strip ────────────────────────────────────────────────── */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
  dark,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  dark?: boolean;
}) {
  return (
    <div role="tablist" className={cn("no-scrollbar flex gap-2 overflow-x-auto", className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition-all",
            value === t.value
              ? "bg-brand text-white shadow-[0_8px_20px_-8px_rgb(20_99_255/0.8)]"
              : dark
                ? "bg-white/5 text-white/70 ring-1 ring-white/10 hover:bg-white/10"
                : "bg-white text-muted ring-1 ring-line hover:text-ink hover:ring-ink/30",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
