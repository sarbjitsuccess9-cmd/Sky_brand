"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useScroll, useTransform } from "motion/react";
import { cn } from "@/lib/utils";

/* Motion helpers. Content is visible without JS; animation only adds polish. */

/** Infinite horizontal marquee. Children are rendered twice for a seamless loop. */
export function Marquee({ children, reverse, className, speed = 40 }: { children: React.ReactNode; reverse?: boolean; className?: string; speed?: number }) {
  return (
    <div className={cn("group relative flex overflow-hidden", className)}>
      <div
        className={cn("flex w-max shrink-0 items-center group-hover:[animation-play-state:paused]", reverse ? "animate-marquee-rev" : "animate-marquee")}
        style={{ animationDuration: `${speed}s` }}
      >
        <div className="flex shrink-0 items-center">{children}</div>
        <div className="flex shrink-0 items-center" aria-hidden>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Counts up to `to` when scrolled into view. */
export function CountUp({ to, prefix = "", suffix = "", decimals = 0, className }: { to: number; prefix?: string; suffix?: string; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, to, { duration: 1.6, ease: [0.16, 1, 0.3, 1], onUpdate: setV });
    return () => c.stop();
  }, [inView, to]);
  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {prefix}
      {v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

/** Moves its child vertically as the page scrolls (parallax). */
export function Parallax({ children, offset = 60, className }: { children: React.ReactNode; offset?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  return (
    <div ref={ref} className={cn("relative overflow-hidden", className)}>
      <motion.div style={{ y }} className="h-full w-full">
        {children}
      </motion.div>
    </div>
  );
}

/** Smooth inertial scrolling for marketing pages (not used inside Engine/Admin). Starts when the browser is idle, loads its code on demand,
 *  and is skipped on touch screens, low-memory/low-core devices, data-saver and reduced-motion (native scrolling is better there). */
export function SmoothScroll() {
  useEffect(() => {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.matchMedia("(pointer: coarse)").matches) return;
    if ((nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4 || nav.connection?.saveData) return;
    let stop = () => {};
    let cancelled = false;
    const start = async () => {
      const { default: LenisLib } = await import("lenis");
      if (cancelled) return;
      const lenis = new LenisLib({ duration: 1.1, smoothWheel: true });
      let raf = 0;
      const loop = (t: number) => {
        lenis.raf(t);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      stop = () => {
        cancelAnimationFrame(raf);
        lenis.destroy();
      };
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const hasIdle = typeof w.requestIdleCallback === "function";
    const id = hasIdle ? w.requestIdleCallback!(start, { timeout: 3000 }) : window.setTimeout(start, 1500);
    return () => {
      cancelled = true;
      if (hasIdle) w.cancelIdleCallback?.(id);
      else clearTimeout(id);
      stop();
    };
  }, []);
  return null;
}
