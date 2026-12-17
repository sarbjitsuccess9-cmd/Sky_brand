"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useScroll, useTransform } from "motion/react";
import Lenis from "lenis";
import { cn } from "@/lib/utils";

/* Motion helpers. Content is visible without JS; animation only adds polish. */

/** Fade + rise into view once. */
export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
  as = "div",
  "data-sec": dataSec,
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
  /** Home section key — lets the intent CSS re-order it (src/features/intent/config.ts). */
  "data-sec"?: string;
}) {
  const M = motion[as];
  return (
    <M
      className={className}
      data-sec={dataSec}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </M>
  );
}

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

/** Smooth inertial scrolling for marketing pages (not used inside Engine/Admin). */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let raf = 0;
    const loop = (t: number) => {
      lenis.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, []);
  return null;
}
