"use client";

import { useEffect } from "react";
import { Download, Printer } from "lucide-react";
import type { PaperSize } from "../types";

const PAGE: Record<PaperSize, string> = { A4: "A4", A5: "A5", THERMAL80: "80mm 297mm" };

/** Print-exact page rules (vector text, no browser margins) + optional auto-print for "Download PDF". */
export function PrintStyle({ paper }: { paper: PaperSize }) {
  return (
    <style>{`@page{size:${PAGE[paper]};margin:0}@media print{html,body{background:#fff!important}.no-print{display:none!important}.fit-inner{transform:none!important;width:auto!important}.fit-outer{height:auto!important;overflow:visible!important}.print-root{padding:0!important;margin:0!important;box-shadow:none!important}}`}</style>
  );
}

export function AutoPrint({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => void document.fonts.ready.then(() => window.print()), 500);
    return () => clearTimeout(t);
  }, [enabled]);
  return null;
}

export function PrintBar({ title }: { title: string }) {
  return (
    <div className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-white/90 px-4 py-2.5 backdrop-blur">
      <p className="min-w-0 truncate text-[14px] font-semibold">{title}</p>
      <div className="flex gap-2">
        <button onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-[13px] font-semibold text-white shadow-glow transition hover:bg-brand-600">
          <Download className="size-4" /> Download PDF
        </button>
        <button onClick={() => window.print()} className="hidden h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold transition hover:bg-mist sm:inline-flex" aria-label="Print">
          <Printer className="size-4" /> Print
        </button>
      </div>
    </div>
  );
}
