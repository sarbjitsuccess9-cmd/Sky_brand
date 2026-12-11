"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Page-view beacon: one tiny POST per page, one more when the page is left (how long it stayed). Sends the path only.
// Silent when the browser says Do-Not-Track / Global Privacy Control, when `sky_notrack=1`, on /admin and in the staff panel.
// Mounted once in the root layout.
const off = () => {
  try {
    const n = navigator as Navigator & { globalPrivacyControl?: boolean };
    return n.doNotTrack === "1" || n.globalPrivacyControl === true || document.cookie.includes("sky_notrack=1");
  } catch {
    return false;
  }
};

// React dev mode mounts effects twice; never send the same page twice within 1.5 s.
let lastSent: { path: string; at: number } | null = null;

export function TrackBeacon() {
  const path = usePathname();
  const cur = useRef<{ pv: number | null; at: number; sent: boolean } | null>(null);
  const first = useRef(true);

  useEffect(() => {
    const finish = () => {
      const c = cur.current;
      if (!c || c.sent || !c.pv) return;
      c.sent = true;
      const ms = Math.round(performance.now() - c.at);
      if (ms < 300) return;
      const blob = new Blob([JSON.stringify({ t: "dur", pv: c.pv, ms })], { type: "text/plain" });
      navigator.sendBeacon?.("/api/track", blob);
    };
    if (!path || path.startsWith("/admin") || off()) return;
    finish();
    const nowTs = Date.now();
    if (lastSent && lastSent.path === path && nowTs - lastSent.at < 1500) return;
    lastSent = { path, at: nowTs };
    const state = { pv: null as number | null, at: performance.now(), sent: false };
    cur.current = state;
    const body: Record<string, unknown> = { t: "pv", path };
    if (first.current) {
      first.current = false;
      if (document.referrer) body.ref = document.referrer;
      const q = new URLSearchParams(location.search);
      const utm = { source: q.get("utm_source") ?? undefined, medium: q.get("utm_medium") ?? undefined, campaign: q.get("utm_campaign") ?? undefined };
      if (utm.source || utm.medium || utm.campaign) body.utm = utm;
    }
    fetch("/api/track", { method: "POST", body: JSON.stringify(body), keepalive: true, headers: { "content-type": "text/plain" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { pv?: number } | null) => {
        if (j?.pv) state.pv = j.pv;
      })
      .catch(() => undefined);
    const hide = () => document.visibilityState === "hidden" && finish();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", finish);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", finish);
      finish();
    };
  }, [path]);
  return null;
}
