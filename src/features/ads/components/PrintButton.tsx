"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-4 text-[13px] font-bold text-ink hover:bg-mist">
      Print / save as PDF
    </button>
  );
}
