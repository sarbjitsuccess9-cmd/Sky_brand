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
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [go, onClose]);
  const page = doc.pages[i]!;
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
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 sm:p-6">
        <svg viewBox={`0 0 ${page.w} ${page.h}`} className="max-h-full max-w-full bg-white shadow-2xl" style={{ aspectRatio: `${page.w} / ${page.h}`, height: "100%", width: "auto" }} data-testid="present-slide" data-w={page.w} data-h={page.h}>
          <PageContent page={page} brand={brand} values={values} px={1400} />
        </svg>
        <button type="button" aria-label="Previous slide" onClick={() => go(-1)} disabled={i === 0} className="absolute left-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 disabled:opacity-25"><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Next slide" onClick={() => go(1)} disabled={i === doc.pages.length - 1} className="absolute right-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 disabled:opacity-25"><ChevronRight className="size-5" /></button>
      </div>
    </div>
  );
}
