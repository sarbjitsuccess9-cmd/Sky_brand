"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Play, RotateCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { webpOf } from "@/lib/mediaWebp";

// Product page gallery. Items are image URLs (already through resolveImage) or video files (.mp4/.webm/.mov → played inline,
// poster = first image). `view360` is an optional folder-less 360° slot: pass an array of frames and it becomes a drag-to-spin item.
// Phone: swipe strip + dots + counter, tap = full-screen viewer. Desktop: thumbnails left, hover-zoom, click = full-screen viewer.
// The frame has a fixed aspect ratio, so nothing shifts while images load.

const isVideo = (u: string) => /\.(mp4|webm|mov)(\?|$)/i.test(u);
type Item = { kind: "image" | "video" | "spin"; src: string; frames?: string[] };

export function PdpGallery({ images, name, badge, view360 }: { images: string[]; name: string; badge?: React.ReactNode; view360?: string[] }) {
  const items: Item[] = [
    ...images.filter(Boolean).map((src): Item => ({ kind: isVideo(src) ? "video" : "image", src })),
    ...(view360 && view360.length > 3 ? [{ kind: "spin" as const, src: view360[0]!, frames: view360 }] : []),
  ];
  if (!items.length) items.push({ kind: "image", src: "" });
  const poster = items.find((i) => i.kind === "image")?.src;
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [full, setFull] = useState(false);
  const strip = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (i: number) => {
      const n = (i + items.length) % items.length;
      setActive(n);
      const el = strip.current;
      if (el) el.scrollTo({ left: n * el.clientWidth, behavior: "smooth" });
    },
    [items.length],
  );

  return (
    <div>
      {/* Phone: swipe strip */}
      <div className="relative -mx-4 sm:-mx-6 lg:hidden">
        <div
          ref={strip}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
          onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        >
          {items.map((it, i) => (
            <div key={`${i}-${it.src}`} className="relative aspect-square w-full shrink-0 snap-center bg-mist">
              <Slide item={it} name={name} i={i} poster={poster} active={active === i} onOpen={() => setFull(true)} />
            </div>
          ))}
        </div>
        {badge && <div className="absolute left-4 top-4 z-10">{badge}</div>}
        <button onClick={() => setFull(true)} aria-label="View full screen" className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/90 text-ink shadow-card backdrop-blur">
          <Maximize2 className="size-5" />
        </button>
        {items.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {items.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full bg-white/90 shadow transition-all", i === active ? "w-5" : "w-1.5 opacity-60")} />
            ))}
          </div>
        )}
      </div>

      {/* Desktop: thumbs + hover zoom */}
      <div className="hidden gap-3 lg:grid lg:grid-cols-[84px_1fr]">
        <div className="flex max-h-[640px] flex-col gap-2.5 overflow-y-auto no-scrollbar">
          {items.map((it, i) => (
            <button
              key={`${i}-${it.src}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
              aria-label={`Show ${it.kind === "video" ? "video" : it.kind === "spin" ? "360° view" : `photo ${i + 1}`}`}
              className={cn("relative aspect-square shrink-0 overflow-hidden rounded-xl bg-mist ring-2 transition", i === active ? "ring-brand" : "ring-transparent hover:ring-line")}
            >
              {it.kind === "video" ? (
                poster ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={poster} alt="" className="size-full object-cover opacity-70" /> : null
              ) : (
                <picture className="contents">
                  {webpOf(it.src) && <source srcSet={webpOf(it.src)!} type="image/webp" />}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.src} alt="" width={84} height={84} className="size-full object-cover" loading={i < 5 ? "eager" : "lazy"} />
                </picture>
              )}
              {it.kind !== "image" && (
                <span className="absolute inset-0 grid place-items-center bg-ink/30 text-white">{it.kind === "video" ? <Play className="size-5 fill-white" /> : <RotateCw className="size-5" />}</span>
              )}
            </button>
          ))}
        </div>
        <div
          className="relative aspect-square overflow-hidden rounded-3xl bg-mist"
          onMouseMove={(e) => {
            if (items[active]?.kind !== "image") return;
            const r = e.currentTarget.getBoundingClientRect();
            setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
          }}
          onMouseLeave={() => setZoom(null)}
        >
          <Slide item={items[active] ?? items[0]!} name={name} i={active} poster={poster} active zoom={zoom} onOpen={() => setFull(true)} desktop />
          {badge && <div className="absolute left-4 top-4 z-10">{badge}</div>}
          <button onClick={() => setFull(true)} aria-label="View full screen" className="absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white/90 text-ink shadow-card backdrop-blur transition hover:scale-105">
            <Maximize2 className="size-5" />
          </button>
          <span className="pointer-events-none absolute bottom-4 right-4 z-10 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-muted backdrop-blur">
            {active + 1} / {items.length}
            {items[active]?.kind === "image" ? " · hover to zoom" : ""}
          </span>
        </div>
      </div>

      {full && <Lightbox items={items} start={active} name={name} onClose={() => setFull(false)} onChange={go} />}
    </div>
  );
}

function Slide({ item, name, i, poster, active, zoom, onOpen, desktop }: { item: Item; name: string; i: number; poster?: string; active: boolean; zoom?: { x: number; y: number } | null; onOpen: () => void; desktop?: boolean }) {
  if (item.kind === "video") {
    return (
      <video className="size-full object-cover" src={item.src} poster={poster} controls playsInline preload="metadata" muted={!active} loop aria-label={`${name} — video`} />
    );
  }
  if (item.kind === "spin") return <Spin frames={item.frames!} name={name} />;
  return (
    <button type="button" onClick={onOpen} className={cn("block size-full", desktop ? "cursor-zoom-in" : "")} aria-label="Open photo full screen">
      <picture className="contents">
        {webpOf(item.src) && <source srcSet={webpOf(item.src)!} type="image/webp" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.src}
          alt={`${name} — photo ${i + 1}`}
          width={900}
          height={900}
          className="size-full object-cover transition-transform duration-300 ease-out"
          style={zoom ? { transform: "scale(1.9)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          loading={i === 0 ? "eager" : "lazy"}
          fetchPriority={i === 0 ? "high" : "auto"}
          decoding="async"
          draggable={false}
        />
      </picture>
    </button>
  );
}

/** Drag left/right to spin through frames. */
function Spin({ frames, name }: { frames: string[]; name: string }) {
  const [f, setF] = useState(0);
  const drag = useRef<{ x: number; f: number } | null>(null);
  return (
    <div
      className="relative size-full cursor-ew-resize touch-pan-y select-none"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, f };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const step = Math.round((e.clientX - drag.current.x) / 14);
        setF((((drag.current.f - step) % frames.length) + frames.length) % frames.length);
      }}
      onPointerUp={() => (drag.current = null)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frames[f]} alt={`${name} — 360° view`} className="size-full object-cover" draggable={false} />
      <span className="pointer-events-none absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-semibold shadow-card">
        <RotateCw className="size-3.5" /> Drag to rotate
      </span>
    </div>
  );
}

function Lightbox({ items, start, name, onClose, onChange }: { items: Item[]; start: number; name: string; onClose: () => void; onChange: (i: number) => void }) {
  const [i, setI] = useState(start);
  const [big, setBig] = useState(false);
  const move = useCallback((d: number) => setI((x) => (x + d + items.length) % items.length), [items.length]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", key);
    };
  }, [onClose, move]);
  useEffect(() => onChange(i), [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const it = items[i]!;
  const touch = useRef(0);
  return (
    <div
      className="fixed inset-0 z-[1000] flex flex-col bg-night/95 backdrop-blur"
      role="dialog"
      aria-modal="true"
      aria-label={`${name} photos`}
      onTouchStart={(e) => (touch.current = e.touches[0]!.clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0]!.clientX - touch.current;
        if (!big && Math.abs(dx) > 60) move(dx < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between px-4 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <p className="truncate text-[13px] font-medium text-white/70">
          {i + 1} / {items.length} · {name}
        </p>
        <button onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-full bg-white/10 hover:bg-white/20">
          <X className="size-5" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
        {it.kind === "video" ? (
          <video src={it.src} controls autoPlay playsInline className="max-h-full max-w-full rounded-2xl" />
        ) : it.kind === "spin" ? (
          <div className="aspect-square w-full max-w-[min(80vh,720px)] overflow-hidden rounded-2xl"><Spin frames={it.frames!} name={name} /></div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={it.src}
            alt={name}
            onClick={() => setBig((b) => !b)}
            className={cn("rounded-2xl object-contain transition-all", big ? "max-h-none max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in")}
            style={big ? { width: "180%" } : undefined}
          />
        )}
        {items.length > 1 && (
          <>
            <button onClick={() => move(-1)} aria-label="Previous" className="absolute left-3 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/25"><ChevronLeft className="size-6" /></button>
            <button onClick={() => move(1)} aria-label="Next" className="absolute right-3 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/25"><ChevronRight className="size-6" /></button>
          </>
        )}
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
        {items.map((x, k) => (
          <button key={`${k}-${x.src}`} onClick={() => setI(k)} aria-label={`Photo ${k + 1}`} className={cn("size-14 shrink-0 overflow-hidden rounded-xl ring-2", k === i ? "ring-glow" : "ring-transparent opacity-60")}>
            {x.kind === "video" ? <span className="grid size-full place-items-center bg-white/10 text-white"><Play className="size-4" /></span> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={x.src} alt="" className="size-full object-cover" loading="lazy" />}
          </button>
        ))}
      </div>
    </div>
  );
}
