"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { Character } from "@/components/ui/characters";
import { cn } from "@/lib/utils";
import { LANGS, routeScore, tourText, ui, type StepDTO, type TourDTO } from "../types";
import { StepCard } from "./StepCard";

// The live tour: dims the page, spotlights the element a step points at, and shows the step card next to it. Phones get a bottom sheet.
// Resumable: the parent saves the step index after every move. Esc / ✕ pauses, "Skip tour" ends it, arrows and Enter move.

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A step with no route of its own belongs to the page of the nearest earlier step that has one (or the tour's page). */
export function effectiveRoute(tour: TourDTO, index: number): string {
  for (let i = index; i >= 0; i--) if (tour.steps[i]?.route) return tour.steps[i]!.route!;
  return tour.route;
}
const concretePath = (route: string) => (route && !route.includes("*") ? route.split("?")[0]! : route.endsWith("/*") && !route.slice(0, -2).includes("*") ? route.slice(0, -2) : null);
const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none";
};

function useSpot(selector: string | null, key: string) {
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    setRect(null);
    if (!selector) return;
    let el: HTMLElement | null = null;
    let stop = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      if (!el || !el.isConnected || !visible(el)) {
        setRect((r) => (r ? null : r));
        return;
      }
      const r = el.getBoundingClientRect();
      setRect((p) => (p && Math.abs(p.x - r.left) < 0.5 && Math.abs(p.y - r.top) < 0.5 && Math.abs(p.w - r.width) < 0.5 && Math.abs(p.h - r.height) < 0.5 ? p : { x: r.left, y: r.top, w: r.width, h: r.height }));
    };
    const find = () => {
      if (stop) return;
      try {
        el = ([...document.querySelectorAll(selector)] as HTMLElement[]).find(visible) ?? null;
      } catch {
        el = null;
        return; // bad selector: fall back to a centred card
      }
      if (el) {
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
        measure();
      } else if (tries++ < 12) timer = setTimeout(find, 250);
    };
    find();
    const iv = setInterval(measure, 300);
    const on = () => measure();
    window.addEventListener("scroll", on, true);
    window.addEventListener("resize", on);
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(iv);
      window.removeEventListener("scroll", on, true);
      window.removeEventListener("resize", on);
    };
  }, [selector, key]);
  return rect;
}

export function TourRunner({
  tour, index, lang, onIndex, onLang, onComplete, onEnd, onVote, next, onStartNext, preview,
}: {
  tour: TourDTO; index: number; lang: string; onIndex: (i: number) => void; onLang: (l: string) => void; onComplete: () => void;
  onEnd: (why: "skip" | "exit" | "closed") => void; onVote: (v: "helpful" | "unhelpful") => void; next?: { slug: string; title: string } | null; onStartNext?: (slug: string) => void; preview?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const cardRef = useRef<HTMLDivElement>(null);
  const navUntil = useRef(0);
  const [done, setDone] = useState(false);
  const [voted, setVoted] = useState<string | null>(null);
  const [cardH, setCardH] = useState(260);
  const [vp, setVp] = useState({ w: 1024, h: 768 });
  const [mounted, setMounted] = useState(false);
  const total = tour.steps.length;
  const step: StepDTO | undefined = tour.steps[index];
  const spot = useSpot(!done && step?.selector ? step.selector : null, `${tour.id}:${index}:${pathname}`);

  useEffect(() => setMounted(true), []);

  // go to the page this step lives on (only when the step changes — not when the person walks away on their own)
  useEffect(() => {
    if (done) return;
    const eff = effectiveRoute(tour, index);
    const path = concretePath(eff);
    if (eff && path && routeScore(eff, pathname) === 0) {
      navUntil.current = Date.now() + 5000;
      router.push(path);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, tour.id]);

  // the person walked to another page: pause (progress is already saved) instead of pointing at things that are not there
  useEffect(() => {
    if (done || Date.now() < navUntil.current) return;
    const eff = effectiveRoute(tour, index);
    if (eff && routeScore(eff, pathname) === 0) onEnd("exit");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useLayoutEffect(() => {
    const read = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    setCardH(el.offsetHeight);
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [index, done, mounted]);
  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [index, done, mounted]);

  const go = useCallback((i: number) => onIndex(Math.max(0, Math.min(total - 1, i))), [onIndex, total]);
  const finish = useCallback(() => {
    onComplete();
    setDone(true);
  }, [onComplete]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key === "Escape") onEnd(done ? "closed" : "exit");
      else if (done) return;
      else if (e.key === "ArrowRight" || (e.key === "Enter" && !(t instanceof HTMLButtonElement || t instanceof HTMLAnchorElement))) index >= total - 1 ? finish() : go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [done, index, total, go, finish, onEnd]);

  // phones: keep the spotlighted thing above the bottom sheet
  useEffect(() => {
    if (!spot || vp.w >= 640) return;
    const limit = vp.h - cardH - 24;
    if (spot.y + spot.h > limit && spot.y > 80) window.scrollBy({ top: Math.min(spot.y - 80, spot.y + spot.h - limit), behavior: reduceMotion() ? "auto" : "smooth" });
  }, [spot, cardH, vp.w, vp.h]);

  if (!mounted || (!step && !done)) return null;

  const mobile = vp.w < 640;
  const W = Math.min(392, vp.w - 24);
  let style: React.CSSProperties;
  if (mobile) style = { left: 12, right: 12, bottom: "calc(12px + env(safe-area-inset-bottom))" };
  else if (!spot || done) style = { left: "50%", top: "50%", width: W, transform: "translate(-50%, -50%)" };
  else {
    const pad = 10;
    const below = vp.h - (spot.y + spot.h), above = spot.y, right = vp.w - (spot.x + spot.w), left = spot.x;
    const want = step?.placement ?? "auto";
    const sideNav = spot.x < 300 && spot.w < 320 && right >= W + 24; // menu items on the left edge: keep the card beside the menu, not over it
    const pl = want !== "auto" ? want : sideNav ? "right" : below >= cardH + 24 ? "bottom" : above >= cardH + 24 ? "top" : right >= W + 24 ? "right" : left >= W + 24 ? "left" : "bottom";
    let x = spot.x + spot.w / 2 - W / 2;
    let y = spot.y + spot.h + pad + 6;
    if (pl === "top") y = spot.y - cardH - pad - 6;
    if (pl === "right") { x = spot.x + spot.w + pad + 8; y = spot.y + spot.h / 2 - cardH / 2; }
    if (pl === "left") { x = spot.x - W - pad - 8; y = spot.y + spot.h / 2 - cardH / 2; }
    x = Math.max(12, Math.min(vp.w - W - 12, x));
    y = Math.max(12, Math.min(vp.h - cardH - 12, y));
    style = { left: x, top: y, width: W };
  }

  const progressPct = total > 1 ? ((index + 1) / total) * 100 : 100;
  const last = index >= total - 1;
  const lt = tourText(tour, lang);
  const dimmed = !spot || done;

  const langSwitch = (
    <div className="inline-flex rounded-full border border-line p-0.5 text-[11px] font-semibold" role="group" aria-label={ui(lang, "language")}>
      {LANGS.map((l) => (
        <button key={l.code} type="button" onClick={() => onLang(l.code)} aria-pressed={lang === l.code} className={cn("rounded-full px-2 py-0.5", lang === l.code ? "bg-ink text-white" : "text-muted hover:text-ink")}>
          {l.code === "en" ? "EN" : l.native}
        </button>
      ))}
    </div>
  );

  return createPortal(
    <div data-tour-runner className="pointer-events-none fixed inset-0 z-[2147483000]">
      {dimmed ? (
        <div className="pointer-events-auto absolute inset-0 bg-ink/60 backdrop-blur-[1px]" onClick={() => onEnd(done ? "closed" : "exit")} aria-hidden />
      ) : (
        spot && (
          <div
            aria-hidden
            className="absolute rounded-2xl ring-[3px] ring-glow transition-[left,top,width,height] duration-300 motion-reduce:transition-none"
            style={{ left: spot.x - 6, top: spot.y - 6, width: spot.w + 12, height: spot.h + 12, boxShadow: "0 0 0 9999px rgba(5,7,13,0.6)" }}
          />
        )
      )}
      <div ref={cardRef} tabIndex={-1} role="dialog" aria-label={`${lt.title}: ${step ? stepTitle(step, lang) : ui(lang, "finished")}`} aria-live="polite" className="pointer-events-auto fixed max-h-[calc(100dvh-24px)] overflow-y-auto rounded-3xl outline-none transition-[left,top] duration-300 motion-reduce:transition-none" style={style}>
        {done ? (
          <div className="overflow-hidden rounded-3xl border border-line bg-white p-5 text-center text-ink shadow-lift">
            <div className="flex justify-center"><Character pose="celebrate" size={104} label="" decorative /></div>
            <h3 className="mt-1 font-display text-xl font-extrabold">{ui(lang, "finished")}</h3>
            <p className="mt-1 text-[14px] text-muted">{lt.title}</p>
            <div className="mt-4 flex items-center justify-center gap-2 text-[13px]">
              {voted ? (
                <span className="font-semibold text-ok">{ui(lang, "thanks")}</span>
              ) : (
                <>
                  <span className="text-muted">{ui(lang, "helpful")}</span>
                  <button type="button" onClick={() => { setVoted("helpful"); onVote("helpful"); }} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 font-semibold hover:border-ok hover:text-ok"><ThumbsUp className="size-4" /> {ui(lang, "yes")}</button>
                  <button type="button" onClick={() => { setVoted("unhelpful"); onVote("unhelpful"); }} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 font-semibold hover:border-sale hover:text-sale"><ThumbsDown className="size-4" /> {ui(lang, "no")}</button>
                </>
              )}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {next && onStartNext && (
                <button type="button" onClick={() => onStartNext(next.slug)} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 text-[14px] font-semibold text-white shadow-glow hover:bg-brand-600">
                  {ui(lang, "nextUp")}: {next.title} <ArrowRight className="size-4" />
                </button>
              )}
              <button type="button" onClick={() => onEnd("closed")} className="inline-flex h-10 items-center justify-center rounded-full border border-line px-5 text-[13.5px] font-semibold hover:border-ink">{ui(lang, "gotIt")}</button>
            </div>
          </div>
        ) : (
          step && (
            <StepCard
              step={step} tour={tour} lang={lang} index={index} total={total} showCount
              footer={
                <div className="border-t border-line bg-mist/50 px-4 py-3">
                  <div className="mb-2.5 h-1 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progressPct}%` }} /></div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className="h-10 rounded-full border border-line px-4 text-[13.5px] font-semibold hover:border-ink disabled:opacity-40">{ui(lang, "back")}</button>
                    <button type="button" onClick={() => (last ? finish() : go(index + 1))} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-[14px] font-semibold text-white shadow-glow hover:bg-brand-600">
                      {last ? ui(lang, "done") : ui(lang, "next")} {!last && <ArrowRight className="size-4" />}
                    </button>
                    <button type="button" onClick={() => onEnd("exit")} aria-label={ui(lang, "pause")} title={ui(lang, "pause")} className="grid size-10 place-items-center rounded-full text-muted hover:bg-mist hover:text-ink"><X className="size-5" /></button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <button type="button" onClick={() => onEnd("skip")} className="text-[12.5px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">{ui(lang, "skip")}</button>
                    {preview && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-ink">Preview</span>}
                    {langSwitch}
                  </div>
                </div>
              }
            />
          )
        )}
      </div>
    </div>,
    document.body,
  );
}

function stepTitle(s: StepDTO, lang: string) {
  return lang !== "en" && s.i18n?.[lang]?.title ? s.i18n[lang]!.title! : s.title;
}
