"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Desktop: thumbnails + main image with hover zoom. Phone: swipeable full-width strip with dots. */
export function ProductGallery({ images, name, badge }: { images: string[]; name: string; badge?: React.ReactNode }) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const list = images.length ? images : [""];

  return (
    <div>
      {/* Phone */}
      <div className="relative -mx-4 sm:-mx-6 lg:hidden">
        <div
          ref={strip}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            setActive(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {list.map((src, i) => (
            <div key={i} className="aspect-square w-full shrink-0 snap-center bg-mist">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${name} — photo ${i + 1}`} className="size-full object-cover" loading={i === 0 ? "eager" : "lazy"} />
            </div>
          ))}
        </div>
        {badge && <div className="absolute left-4 top-4">{badge}</div>}
        {list.length > 1 && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {list.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full bg-white/90 shadow transition-all", i === active ? "w-5" : "w-1.5 opacity-60")} />
            ))}
          </div>
        )}
      </div>

      {/* Desktop */}
      <div className="hidden gap-3 lg:grid lg:grid-cols-[76px_1fr]">
        <div className="flex flex-col gap-2.5">
          {list.map((src, i) => (
            <button
              key={i}
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              className={cn("aspect-square overflow-hidden rounded-xl bg-mist ring-2 transition", i === active ? "ring-brand" : "ring-transparent hover:ring-line")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
        <div
          className="relative aspect-square cursor-zoom-in overflow-hidden rounded-3xl bg-mist"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
          }}
          onMouseLeave={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={list[active]}
            alt={name}
            className="size-full object-cover transition-transform duration-300 ease-out"
            style={zoom ? { transform: "scale(1.9)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
          {badge && <div className="absolute left-4 top-4">{badge}</div>}
          <span className="absolute bottom-4 right-4 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-muted backdrop-blur">
            {active + 1} / {list.length} · hover to zoom
          </span>
        </div>
      </div>
    </div>
  );
}
