"use client";

import { useEffect } from "react";

/**
 * View counter for pages that are cached and shared (blog posts, product pages): the server renders them once for everyone, so it cannot
 * count a visit while rendering. The browser says "seen" once per page per tab instead (bots that do not run scripts are not counted).
 */
export function ContentView({ kind, id }: { kind: "post" | "product"; id: number }) {
  useEffect(() => {
    const key = `sky_seen_${kind}_${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* private window: count it */
    }
    void fetch("/api/content-view", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id }), keepalive: true }).catch(() => undefined);
  }, [kind, id]);
  return null;
}
