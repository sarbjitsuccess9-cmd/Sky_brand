"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { AdCard } from "./AdCard";

type Ad = { ref: string; format: "image" | "video" | "text"; headline: string; body: string; cta: string; image: string | null; video: string | null; advertiser: string; w: number; h: number };

/**
 * Drop one place for ads on any page:   <AdSlot slot="category_top" categoryId={12} />
 * It asks /api/ads/serve in the browser (so cached pages still get ads picked for this visitor), shows labelled "Sponsored" ads,
 * and tells /api/ads/track once an ad was really on screen. No ads → renders nothing (no gap).
 * Keys: home_hero home_rail category_top search_top product_related store_directory blog_inline webinar_list panel_engine panel_seller panel_account panel_network
 */
export function AdSlot({ slot, query, terms, categoryId, state, city, className, grid }: { slot: string; query?: string; terms?: string; categoryId?: number; state?: string; city?: string; className?: string; grid?: boolean }) {
  const [ads, setAds] = useState<Ad[]>([]);
  useEffect(() => {
    let live = true;
    const p = new URLSearchParams({ slot });
    if (query) p.set("q", query);
    if (terms) p.set("terms", terms);
    if (categoryId) p.set("cat", String(categoryId));
    if (state) p.set("state", state);
    if (city) p.set("city", city);
    fetch(`/api/ads/serve?${p}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { ads: [] }))
      .then((j: { ads?: Ad[] }) => live && setAds(Array.isArray(j.ads) ? j.ads : []))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slot, query, terms, categoryId, state, city]);
  if (!ads.length) return null;
  return (
    <div className={cn(grid || (ads[0] && ads[0].w / ads[0].h < 3) ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3", className)} data-ad-slot={slot}>
      {ads.map((a) => (
        <Seen key={a.ref} refId={a.ref}>
          <AdCard as="a" href={`/ads/go/${a.ref}`} ad={a} />
        </Seen>
      ))}
    </div>
  );
}

const sent = new Set<string>();
/** Fires the view beacon once, when at least half of the ad has been on screen for a moment. */
function Seen({ refId, children }: { refId: string; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node || sent.has(refId)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      (es) => {
        const on = es.some((e) => e.isIntersecting);
        if (on && !timer)
          timer = setTimeout(() => {
            if (sent.has(refId)) return;
            sent.add(refId);
            const body = JSON.stringify({ refs: [refId] });
            try {
              if (!navigator.sendBeacon?.("/api/ads/track", new Blob([body], { type: "application/json" }))) throw new Error("no beacon");
            } catch {
              fetch("/api/ads/track", { method: "POST", body, keepalive: true }).catch(() => undefined);
            }
            io.disconnect();
          }, 700);
        else if (!on && timer) {
          clearTimeout(timer);
          timer = undefined;
        }
      },
      { threshold: 0.5 },
    );
    io.observe(node);
    return () => {
      io.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [refId]);
  return <div ref={el}>{children}</div>;
}
