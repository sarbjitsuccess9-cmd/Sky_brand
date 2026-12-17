"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-2 flex items-stretch gap-2">
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[12.5px]" aria-label="Private link" />
      <button type="button" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }).catch(() => undefined); }} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-[13px] font-semibold text-white">
        {done ? <Check className="size-4" /> : <Copy className="size-4" />} {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
