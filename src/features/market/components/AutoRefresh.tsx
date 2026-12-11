"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-reads the server data of the page every `seconds` while the tab is visible (0 = never). No animation, no flicker. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!seconds || seconds < 15) return;
    const id = window.setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [seconds, router]);
  return null;
}
