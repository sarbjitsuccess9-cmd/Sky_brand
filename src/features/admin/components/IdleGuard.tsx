"use client";

import { useEffect } from "react";

/**
 * Staff idle timeout. Real activity (pointer, keys, touch, scroll) pings /api/admin/touch at most once a minute, which refreshes the
 * server-side idle stamp. After `idleSeconds` with no activity the page leaves for the sign-in page — the server has already stopped
 * trusting the session by then, so this only saves the person from a confusing error.
 */
export function IdleGuard({ idleSeconds, loginPath }: { idleSeconds: number; loginPath: string }) {
  useEffect(() => {
    let last = Date.now();
    let pinged = Date.now();
    const bump = () => {
      last = Date.now();
      if (last - pinged > 60_000) {
        pinged = last;
        void fetch("/api/admin/touch", { method: "POST", credentials: "same-origin", keepalive: true }).then((r) => {
          if (r.status === 401) window.location.assign(`${loginPath}?blocked=idle`);
        }).catch(() => undefined);
      }
    };
    const events = ["pointerdown", "keydown", "touchstart", "scroll", "mousemove"] as const;
    for (const e of events) window.addEventListener(e, bump, { passive: true });
    const t = setInterval(() => {
      if (document.visibilityState !== "visible" && Date.now() - last < idleSeconds * 1000) return;
      if (Date.now() - last > idleSeconds * 1000) window.location.assign(`${loginPath}?blocked=idle`);
    }, 15_000);
    return () => {
      for (const e of events) window.removeEventListener(e, bump);
      clearInterval(t);
    };
  }, [idleSeconds, loginPath]);
  return null;
}
