"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-600 print:hidden">
      <Printer className="size-4" /> Print / save as PDF
    </button>
  );
}
