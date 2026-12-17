"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Banner } from "@/features/catalog/queries";
import { heroThumb, webpOf } from "@/lib/mediaWebp";

const DURATION = 6500;

/** Home hero: crossfading banners with slow Ken-Burns, progress thumbnails and swipe on phones. */
export function HeroSlider({ slides }: { slides: Banner[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0); // restarts the progress animation
  const touch = useRef<number | null>(null);
  const n = slides.length;

  const go = useCallback((to: number) => {
    setI(((to % n) + n) % n);
    setTick((t) => t + 1);
  }, [n]);

  useEffect(() => {
    if (paused || n < 2) return;
    const t = setTimeout(() => go(i + 1), DURATION);
    return () => clearTimeout(t);
  }, [i, paused, n, go, tick]);

  if (!n) return null;
  const s = slides[i]!;
  const [line1, ...rest] = s.title.split(" ");
  const titleRest = rest.join(" ");

  return (
    <div
      className="group/hero relative h-[460px] overflow-hidden rounded-3xl bg-night text-white sm:h-[500px] lg:h-[540px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touch.current;
        if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
      aria-roledescription="carousel"
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={s.id}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.06 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        >
          {webpOf(s.image_path) ? (
            <picture className="contents">
              <source srcSet={webpOf(s.image_path)!} type="image/webp" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.image_path} alt="" className="absolute inset-0 size-full animate-pan object-cover" fetchPriority={i === 0 ? "high" : undefined} />
            </picture>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.image_path} alt="" className="absolute inset-0 size-full animate-pan object-cover" fetchPriority={i === 0 ? "high" : undefined} />
          )}
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-night via-night/75 to-night/5" />
      <div className="absolute inset-0 bg-gradient-to-t from-night/90 via-transparent to-transparent" />
      <div className="grid-lines absolute inset-0 opacity-30 [mask-image:linear-gradient(to_right,black,transparent_60%)]" />

      <div className="relative flex h-full flex-col justify-between p-6 sm:p-10 lg:p-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={s.id}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-xl"
          >
            {s.eyebrow && (
              <p className="mb-4 inline-flex flex-wrap items-center gap-x-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/80 backdrop-blur">
                <span className="size-1.5 rounded-full bg-glow" /> {s.eyebrow}
              </p>
            )}
            <h1 className="font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-5xl lg:text-[58px]">
              {line1} <span className="text-gradient">{titleRest}</span>
            </h1>
            {s.subtitle && <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/75 sm:text-base">{s.subtitle}</p>}
            {s.price !== null && (
              <p className="mt-4 flex items-baseline gap-2">
                <span className="text-sm text-white/60">from</span>
                <span className="font-display text-3xl font-bold">{formatINR(s.price)}</span>
                {s.old_price !== null && <span className="text-white/50 line-through">{formatINR(s.old_price)}</span>}
              </p>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={s.link}
                className="group/btn inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold shadow-glow transition-all hover:bg-brand-600 active:scale-95"
              >
                {i === 0 ? "Explore products" : "Shop now"}
                <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-1" />
              </Link>
              <Link
                href="/start"
                className="group/btn inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 text-sm font-semibold backdrop-blur transition-all hover:border-white hover:bg-white hover:text-ink active:scale-95"
              >
                Start a business <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-1" />
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Thumbnails with progress */}
        <div className="flex items-end justify-between gap-4">
          <div className="no-scrollbar -mx-1 flex flex-1 gap-2 overflow-x-auto px-1">
            {slides.map((b, k) => (
              <button
                key={b.id}
                onClick={() => go(k)}
                aria-label={`Slide ${k + 1}: ${b.title}`}
                aria-current={k === i}
                className={cn(
                  "group/th relative w-[46px] shrink-0 overflow-hidden rounded-xl border text-left transition-all sm:w-[170px]",
                  k === i ? "border-white/40 bg-white/15" : "border-white/10 bg-white/5 hover:bg-white/10",
                )}
              >
                <span className="flex items-center gap-2 p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={heroThumb(b.image_path)} alt="" width={32} height={32} className="size-8 shrink-0 rounded-lg object-cover" />
                  <span className="hidden min-w-0 sm:block">
                    <span className="block truncate text-[11px] font-semibold">{b.title}</span>
                    <span className="block truncate text-[10px] text-white/50">{b.eyebrow}</span>
                  </span>
                </span>
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/10">
                  {k === i && (
                    <motion.span
                      key={`${tick}-${paused}`}
                      className="block h-full bg-glow"
                      initial={{ width: "0%" }}
                      animate={{ width: paused ? undefined : "100%" }}
                      transition={{ duration: DURATION / 1000, ease: "linear" }}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <button onClick={() => setPaused((p) => !p)} className="grid size-10 place-items-center rounded-full border border-white/20 bg-white/5 backdrop-blur transition hover:bg-white hover:text-ink" aria-label={paused ? "Play" : "Pause"}>
              {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
            </button>
            <button onClick={() => go(i - 1)} className="grid size-10 place-items-center rounded-full border border-white/20 bg-white/5 backdrop-blur transition hover:bg-white hover:text-ink" aria-label="Previous slide">
              <ChevronLeft className="size-4" />
            </button>
            <button onClick={() => go(i + 1)} className="grid size-10 place-items-center rounded-full border border-white/20 bg-white/5 backdrop-blur transition hover:bg-white hover:text-ink" aria-label="Next slide">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <p className="pointer-events-none absolute right-6 top-6 hidden font-mono text-xs text-white/50 sm:block lg:right-10 lg:top-10">
          <span className="text-white">{String(i + 1).padStart(2, "0")}</span> / {String(n).padStart(2, "0")}
        </p>
      </div>
    </div>
  );
}
