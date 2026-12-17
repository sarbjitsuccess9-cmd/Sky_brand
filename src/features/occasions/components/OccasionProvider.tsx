"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { activeOn, dayAt, rushNow } from "../calendar";
import { MOTIFS } from "../art/motifs";
import type { OccItem, OccSlice, RushWin } from "../types";
import "../occasions.css";

export type RushState = { win: RushWin; leftMin: number } | null;
type Value = {
  slice: OccSlice;
  today: string;
  /** every occasion in its window today (banner order) */
  list: OccItem[];
  /** the one that themes the logo / favicon / splash */
  logoItem: OccItem | null;
  rush: RushState;
  /** set when someone opened the site with ?occasion=… (admin preview, screenshots) */
  previewing: string | null;
  exitPreview: () => void;
};
const EMPTY: OccSlice = { today: "1970-01-01", settings: { logo: false, banner: false, splash: false, icons: false, rush: false, region: "in", tz: 330 }, items: [], rush: [] };
const Ctx = createContext<Value>({ slice: EMPTY, today: EMPTY.today, list: [], logoItem: null, rush: null, previewing: null, exitPreview: () => {} });
export const useOccasion = () => useContext(Ctx);

const PREVIEW_KEY = "sky_occ_preview";
const safe = <T, D>(f: () => T, d: D): T | D => { try { return f(); } catch { return d; } };

/** A stand-in item for "?occasion=<slug or motif>" previews, built from the slice, the motif registry or the public API. */
function synth(key: string, today: string): OccItem | null {
  const m = MOTIFS[key];
  if (!m) return null;
  return { slug: key, name: m.label, motif: key, tone: m.tone, cat: "preview", pri: 999, from: today, to: today, start: today, end: today, a: null, b: null, headline: m.label, subline: "Preview of this occasion's logo.", cta: null, hist: null, logo: true, banner: false, app: true };
}

/**
 * Holds the occasion state for the page shell. The server only embeds `slice` (a few occasions near today + the rush windows); the
 * browser decides what is "today" and "right now" (IST) with its own clock, so the cached HTML is the same for everyone and never
 * goes stale. First render uses the slice's own date, so hydration matches the server; the real clock takes over after mount.
 */
export function OccasionProvider({ slice, children }: { slice: OccSlice; children: React.ReactNode }) {
  const [today, setToday] = useState(slice.today);
  const [rush, setRush] = useState<RushState>(null);
  const [preview, setPreview] = useState<{ key: string; item: OccItem | null } | null>(null);

  // clock
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      setToday(dayAt(now, slice.settings.tz));
      setRush(slice.settings.rush ? rushNow(slice.rush, now, slice.settings.tz) : null);
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    const vis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, [slice]);

  // preview (?occasion=slug | motif key, ?occasion=off to leave) — remembered for the tab so you can browse around in it
  useEffect(() => {
    const q = safe(() => new URLSearchParams(window.location.search).get("occasion"), null);
    if (q === "off") { safe(() => sessionStorage.removeItem(PREVIEW_KEY), 0); setPreview(null); return; }
    const key = (q ?? safe(() => sessionStorage.getItem(PREVIEW_KEY), null) ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
    if (!key) return;
    safe(() => sessionStorage.setItem(PREVIEW_KEY, key), 0);
    const fromSlice = slice.items.find((i) => i.slug === key) ?? null;
    if (fromSlice) { setPreview({ key, item: { ...fromSlice, from: dayAt(Date.now(), slice.settings.tz), to: dayAt(Date.now(), slice.settings.tz), start: dayAt(Date.now(), slice.settings.tz), end: dayAt(Date.now(), slice.settings.tz), pri: 999, banner: true } }); return; }
    setPreview({ key, item: synth(key, today) });
    fetch(`/api/v1/occasions?slug=${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const it: OccItem | undefined = j?.data?.item;
        if (it) { const t = dayAt(Date.now(), slice.settings.tz); setPreview({ key, item: { ...it, from: t, to: t, start: t, end: t, pri: 999, banner: true } }); }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slice]);

  const exitPreview = useCallback(() => { safe(() => sessionStorage.removeItem(PREVIEW_KEY), 0); setPreview(null); }, []);

  const value = useMemo<Value>(() => {
    const st = slice.settings;
    let list = activeOn(slice.items, today);
    if (preview?.item) list = [preview.item];
    const logoItem = preview?.item ?? (st.logo ? list.find((i) => i.logo) ?? null : null);
    const solemn = list.some((i) => i.tone === "solemn" && i.start <= today && today <= i.end);
    return { slice, today, list: preview?.item || st.banner ? list : [], logoItem, rush: solemn ? null : rush, previewing: preview?.key ?? null, exitPreview };
  }, [slice, today, rush, preview, exitPreview]);

  // page-level hooks for CSS: html[data-occ], html[data-occ-tone], html[data-rush]
  useEffect(() => {
    const el = document.documentElement;
    const set = (k: string, v: string | null | undefined) => (v ? el.setAttribute(k, v) : el.removeAttribute(k));
    set("data-occ", value.logoItem?.slug);
    set("data-occ-tone", value.logoItem?.tone);
    set("data-rush", value.rush ? String(value.rush.win.id) : null);
  }, [value.logoItem, value.rush]);

  // favicon / touch icon for the day (a small badge on the round mark), where the browser lets a page change it. The existing <link>s are
  // re-pointed in place (and put back afterwards); re-applied after client-side navigation, which can rewrite the head.
  const pathname = usePathname();
  useEffect(() => {
    const it = value.logoItem;
    if (!it || !it.app || !slice.settings.icons) return;
    const src = (size: number) => `/api/occasions/icon/${encodeURIComponent(it.motif)}?size=${size}`;
    const touched = new Set<HTMLLinkElement>();
    const apply = () => {
      document.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]').forEach((l) => {
        if (l.dataset.occOrig !== undefined) return;
        const big = /(^|\s)(1[89]\d|[2-5]\d\d)x/.test(l.getAttribute("sizes") ?? "") || l.rel === "apple-touch-icon";
        l.dataset.occOrig = l.getAttribute("href") ?? "";
        l.dataset.occType = l.getAttribute("type") ?? "";
        l.setAttribute("href", src(l.rel === "apple-touch-icon" ? 180 : big ? 192 : 32));
        if (!l.rel.includes("apple")) l.setAttribute("type", "image/png");
        touched.add(l);
      });
    };
    apply();
    const mo = new MutationObserver(apply); // Next/React add their own icon links a moment after hydration
    mo.observe(document.head, { childList: true });
    return () => {
      mo.disconnect();
      touched.forEach((l) => {
        if (l.dataset.occOrig === undefined) return;
        l.setAttribute("href", l.dataset.occOrig);
        if (l.dataset.occType) l.setAttribute("type", l.dataset.occType); else l.removeAttribute("type");
        delete l.dataset.occOrig;
        delete l.dataset.occType;
      });
    };
  }, [value.logoItem, slice.settings.icons, pathname]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
