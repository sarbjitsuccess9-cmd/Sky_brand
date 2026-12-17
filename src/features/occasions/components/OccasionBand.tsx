"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Lightbulb, X } from "lucide-react";
import { OccasionWordmark } from "@/components/layout/OccasionWordmark";
import { isAppShell } from "@/lib/native";
import { hhmm, leftText, whenText } from "../calendar";
import { motifHero, motifTheme } from "../art/motifs";
import type { OccItem } from "../types";
import { useOccasion } from "./OccasionProvider";

const dkey = (i: OccItem) => `sky_occ_x_${i.slug}_${i.start}`;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const themeVars = (i: OccItem) => {
  const th = motifTheme(i.motif);
  const s: [string, string] | undefined = i.a && i.b ? [i.a, i.b] : th?.s;
  return (s ? { "--oc-s1": s[0], "--oc-s2": s[1] } : {}) as React.CSSProperties;
};

/** The occasion banner (with the "did you know" history card) and the rush-hour strip. Rendered right under the site header. */
export function OccasionBand() {
  const { list, today, rush, previewing, exitPreview, slice } = useOccasion();
  const [gone, setGone] = useState<Record<string, true>>({});
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const g: Record<string, true> = {};
    for (const i of list) if (store.get(dkey(i))) g[dkey(i)] = true;
    setGone(g);
  }, [list]);

  const show = list.filter((i) => i.banner && (previewing || !gone[dkey(i)]));
  const main = show[0];
  const more = show.length - 1;
  const solemnToday = list.some((i) => i.tone === "solemn" && i.start <= today && today <= i.end);

  return (
    <>
      {previewing && (
        <div className="bg-amber-300 px-4 py-1 text-center text-[12px] font-semibold text-black">
          Previewing the “{previewing}” occasion in this tab ·{" "}
          <button className="underline" onClick={() => { exitPreview(); window.location.replace(window.location.pathname + "?occasion=off"); }}>Exit preview</button>
        </div>
      )}
      {main && (
        <section className="occ-band" data-tone={main.tone} style={themeVars(main)} aria-label={`${main.name}: ${main.headline}`}>
          <div className="wrap relative flex items-center gap-3 py-2.5 sm:py-3">
            <span className="occ-badge" aria-hidden>
              <svg viewBox="-20 -20 40 40"><g dangerouslySetInnerHTML={{ __html: motifHero(main.motif, { dark: false, year: Number(main.start.slice(0, 4)) }) }} /></svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] opacity-80">
                {whenText(main, today) ? `${whenText(main, today)} · ` : ""}{main.name}
                {more > 0 && <Link href="/occasions" className="ml-2 normal-case tracking-normal underline underline-offset-2">+{more} more</Link>}
              </p>
              <p className="font-display text-[15px] font-semibold leading-snug sm:text-[17px]">{main.headline}</p>
              {main.subline && <p className="occ-sub hidden text-[13px] leading-snug sm:block">{main.subline}</p>}
            </div>
            {main.cta && main.tone !== "solemn" && (
              <Link href={main.cta.href} className="occ-btn occ-desk">{main.cta.label} <ArrowRight className="size-3.5" /></Link>
            )}
            {main.hist && (
              <button type="button" className="occ-ghost gap-1.5" aria-expanded={open} aria-controls="occ-history" onClick={() => setOpen((v) => !v)}>
                <Lightbulb className="size-4" /> <span className="max-sm:hidden">Did you know?</span>
              </button>
            )}
            {!previewing && (
              <button type="button" className="occ-ghost" aria-label={`Hide the ${main.name} banner`} onClick={() => { store.set(dkey(main), "1"); setGone((g) => ({ ...g, [dkey(main)]: true })); setOpen(false); }}>
                <X className="size-4" />
              </button>
            )}
          </div>
          {open && main.hist && (
            <div id="occ-history" className="occ-history">
              <div className="wrap grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="max-w-3xl">
                  <p className="font-display text-[15px] font-semibold">{main.hist.title}</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed opacity-90">{main.hist.body}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {main.cta && main.tone !== "solemn" && <Link href={main.cta.href} className="occ-btn occ-mob">{main.cta.label} <ArrowRight className="size-3.5" /></Link>}
                  <Link href={`/occasions/${main.slug}`} className="occ-btn">The story <ArrowRight className="size-3.5" /></Link>
                </div>
              </div>
            </div>
          )}
          {main.cta && main.tone !== "solemn" && !open && (
            <div className="wrap relative pb-2.5 sm:hidden">
              <Link href={main.cta.href} className="text-[13px] font-semibold underline underline-offset-2">{main.cta.label} →</Link>
            </div>
          )}
        </section>
      )}
      {rush && !solemnToday && slice.settings.rush && (
        <div className="occ-rush" data-style={rush.win.style} role="status" aria-live="off">
          <div className="wrap flex items-center gap-2.5 py-1.5 sm:gap-3">
            <span className="occ-chip inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider">
              <span className="occ-live" /> Rush hour
            </span>
            <p className="min-w-0 flex-1 truncate">
              <strong className="font-semibold">{rush.win.headline}</strong>
              {rush.win.offer && <span className="ml-2 text-white/80 max-sm:hidden">{rush.win.offer}</span>}
            </p>
            <span className="hidden shrink-0 tabular-nums text-white/70 md:inline">{hhmm(rush.win.s)}–{hhmm(rush.win.e)} · {leftText(rush.leftMin)} left</span>
            {rush.win.cta && <Link href={rush.win.cta.href} className="shrink-0 font-semibold underline underline-offset-2">{rush.win.cta.label}</Link>}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * First open of the day inside the installed app (PWA / Capacitor shell): a short splash with the day's logo and greeting.
 * Shown once per occasion per day; tap to skip. Never blocks the page behind it for more than ~2.5 s (1.2 s with reduced motion).
 */
export function OccasionSplash() {
  const { logoItem, slice, today } = useOccasion();
  const [show, setShow] = useState<OccItem | null>(null);
  const [out, setOut] = useState(false);
  useEffect(() => {
    const force = new URLSearchParams(window.location.search).get("occ_splash") === "1";
    if (!logoItem || !logoItem.app || !slice.settings.splash) return;
    if (!force && !isAppShell()) return;
    const k = `sky_occ_splash_${logoItem.slug}_${today}`;
    if (!force && store.get(k)) return;
    store.set(k, "1");
    setShow(logoItem);
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = window.setTimeout(() => setOut(true), quick ? 1200 : 2400);
    const t2 = window.setTimeout(() => setShow(null), quick ? 1300 : 2850);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [logoItem, slice.settings.splash, today]);
  if (!show) return null;
  const close = () => { setOut(true); window.setTimeout(() => setShow(null), 200); };
  return (
    <div className="occ-splash" data-tone={show.tone} data-out={out ? "" : undefined} style={themeVars(show)} role="dialog" aria-label={show.headline} onClick={close}>
      <div className="flex max-w-sm flex-col items-center gap-5">
        <OccasionWordmark motif={show.motif} dark a={show.a} b={show.b} year={Number(show.start.slice(0, 4))} className="occ-splash-logo" />
        <div className="occ-splash-copy mt-3">
          <p className="font-display text-2xl font-semibold leading-tight">{show.headline}</p>
          {show.subline && <p className="mt-2 text-[14px] leading-snug text-white/75">{show.subline}</p>}
          <p className="mt-6 text-[11px] uppercase tracking-[0.2em] text-white/45">Tap to continue</p>
        </div>
      </div>
    </div>
  );
}

