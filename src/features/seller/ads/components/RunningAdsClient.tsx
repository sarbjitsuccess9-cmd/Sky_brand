"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Megaphone, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type CornerSlide = {
  key: string;
  kind: "sky" | "sponsored" | "own";
  label: string;
  headline: string;
  cta: string;
  image: string;
  href: string;
};

/** Compact (~320×180) rotating ad card with a muted looping video bubble. */
export function RunningAdsClient({
  slides,
  video,
}: {
  slides: CornerSlide[];
  video: { src: string; poster: string; href: string; label: string };
}) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const n = slides.length;

  useEffect(() => {
    if (paused || n < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 4200);
    return () => clearInterval(t);
  }, [paused, n]);

  if (!n || hidden) return null;

  return (
    <div
      className="relative h-[180px] w-[320px] max-w-full overflow-hidden rounded-[22px] text-white shadow-[0_24px_60px_-24px_rgba(20,24,36,.55)] ring-1 ring-white/10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Ads"
    >
      {slides.map((s, k) => (
        <Link
          key={s.key}
          href={s.href}
          aria-hidden={k !== i}
          tabIndex={k === i ? 0 : -1}
          className={cn("absolute inset-0 transition-all duration-700 ease-out", k === i ? "z-[1] scale-100 opacity-100" : "z-0 scale-[1.06] opacity-0")}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.image} alt="" className={cn("size-full object-cover", k === i && "animate-[ph-kenburns_6s_ease-out_both]")} />
          <span className="absolute inset-0 bg-gradient-to-tr from-black/80 via-black/35 to-transparent" />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md">
            <Megaphone className="size-3" /> {s.label}
          </span>
          <span className="absolute bottom-3 left-3 right-[118px]">
            <span className="block text-[14.5px] font-extrabold leading-snug [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">{s.headline}</span>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#141824]">
              {s.cta} <ArrowUpRight className="size-3" />
            </span>
          </span>
        </Link>
      ))}

      {/* Video bubble */}
      <Link
        href={video.href}
        className="group absolute bottom-3 right-3 z-[2] h-[62px] w-[104px] overflow-hidden rounded-2xl ring-2 ring-white/70 shadow-lg transition hover:scale-[1.04]"
        title={video.label}
      >
        <video src={video.src} poster={video.poster} autoPlay muted loop playsInline preload="metadata" className="size-full object-cover" />
        <span className="absolute left-1.5 top-1.5 rounded bg-black/55 px-1 text-[9px] font-extrabold uppercase tracking-wider">Ad</span>
      </Link>

      {/* Progress dots */}
      <div className="absolute right-3 top-3.5 z-[2] flex gap-1">
        {slides.map((s, k) => (
          <button
            key={s.key}
            type="button"
            aria-label={`Show ad ${k + 1}`}
            onClick={() => setI(k)}
            className={cn("h-1.5 rounded-full transition-all", k === i ? "w-5 bg-white" : "w-1.5 bg-white/45 hover:bg-white/80")}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => setHidden(true)}
        className="absolute right-2 top-8 z-[2] grid size-5 place-items-center rounded-full bg-black/35 opacity-0 transition hover:bg-black/60 focus:opacity-100 [div:hover>&]:opacity-100"
        aria-label="Hide ads"
      >
        <X className="size-3" />
      </button>
      <style>{`@keyframes ph-kenburns{from{transform:scale(1.08)}to{transform:scale(1)}}`}</style>
    </div>
  );
}
