"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

/** Copy / share a referral link. */
export function CopyLink({ url, label = "Copy invite link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false); // navigator differs between server and client → decide after mount
  useEffect(() => setCanShare(typeof navigator !== "undefined" && "share" in navigator), []);
  async function copy() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "Join me on Sky Brand", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* user closed the share sheet */
    }
  }
  return (
    <button onClick={copy} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink shadow-card transition hover:-translate-y-0.5 active:scale-[.97]">
      {copied ? <Check className="size-4 text-ok" /> : canShare ? <Share2 className="size-4" /> : <Copy className="size-4" />}
      {copied ? "Link copied" : label}
    </button>
  );
}
