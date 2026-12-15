"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyLink({ url, path }: { url: string; path: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* ignore */
        }
      }}
      className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-[12px] text-brand hover:underline"
      title={url}
    >
      {done ? <Check className="size-3 shrink-0" /> : <Copy className="size-3 shrink-0" />} {path}
    </button>
  );
}
