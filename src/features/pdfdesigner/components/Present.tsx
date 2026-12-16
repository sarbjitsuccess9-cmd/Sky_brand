"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import type { Brand, Doc } from "../types";
import { PageContent } from "./PageContent";

/** Full-screen slideshow of the design (works for any page size; slides are 16:9). Arrow keys, space, tap the sides or swipe. */
export function Present({ doc, brand, start = 0, values, onClose }: { doc: Doc; brand: Brand; start?: number; values?: Record<string, string>; onClose: () => void }) {
  const [i, setI] = useState(Math.min(start, doc.pages.length - 1));
  const ref = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const go = useCallback((d: number) => setI((x) => Math.max(0, Math.min(doc.pages.length - 1, x + d))), [doc.pages.length]);
  // Stable listener: a re-render (and effect re-run) in the middle of a key event must not drop it.
  const fns = useRef({ go, onClose });
  fns.current = { go, onClose };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") fns.current.onClose();
      else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); fns.current.go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); fns.current.go(-1); }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, []);
  // Fit the slide inside the stage keeping its exact aspect ratio.
  const stage = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null);
  const page = doc.pages[i]!;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const aw = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const ah = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const r = page.w / page.h;
      const w = Math.min(aw, ah * r);
      setFit({ w, h: w / r });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [page.w, page.h]);
  return (
    <div ref={ref} data-testid="present" role="dialog" aria-label="Presentation" className="fixed inset-0 z-[120] flex flex-col bg-black text-white"
      onTouchStart={(e) => (touch.current = e.touches[0]!.clientX)}
      onTouchEnd={(e) => { if (touch.current !== null) { const dx = e.changedTouches[0]!.clientX - touch.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); touch.current = null; } }}>
      <div className="flex items-center justify-between px-3 py-2 text-[13px]">
        <span data-testid="present-count" className="rounded-full bg-white/10 px-3 py-1 font-semibold tabular-nums">{i + 1} / {doc.pages.length}</span>
        <div className="flex gap-1.5">
          <button type="button" aria-label="Full screen" onClick={() => void ref.current?.requestFullscreen?.().catch(() => {})} className="flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><Maximize2 className="size-4" /></button>
          <button type="button" aria-label="Close presentation" onClick={onClose} className="flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="size-4" /></button>
        </div>
      </div>
      <div ref={stage} className="relative flex min-h-0 flex-1 items-center justify-center p-2 sm:p-6">
        <svg viewBox={`0 0 ${page.w} ${page.h}`} className="bg-white shadow-2xl" style={fit ? { width: fit.w, height: fit.h } : { aspectRatio: `${page.w} / ${page.h}`, height: "100%" }} data-testid="present-slide" data-w={page.w} data-h={page.h}>
          <PageContent page={page} brand={brand} values={values} px={1400} />
        </svg>
        <button type="button" aria-label="Previous slide" onClick={() => go(-1)} disabled={i === 0} className="absolute left-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 disabled:opacity-25"><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Next slide" onClick={() => go(1)} disabled={i === doc.pages.length - 1} className="absolute right-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 disabled:opacity-25"><ChevronRight className="size-5" /></button>
      </div>
    </div>
  );
}
