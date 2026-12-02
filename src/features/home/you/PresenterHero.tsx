"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Maximize2, RotateCcw, Sparkles, Volume1, Volume2, VolumeX, X } from "lucide-react";
import { LiquidSlider } from "@/components/ui/LiquidGlass";
import { media } from "@/lib/media";
import { cn } from "@/lib/utils";

// The founder's presenter script (shown as subtitles; the real recording replaces media.video.presenter).
const SCRIPT = [
  "Finally — after half of your success years, you want to start your business.",
  "Don't waste any more time. Let's begin.",
  "Without interfering with your success hours.",
  "Five steps: your idea, your domain, your documentation, your market…",
  "…and straight to your orders.",
  "Let's get started — together.",
];
const STEPS = ["Idea", "Domain", "Documents", "Market", "Orders"];

/** YOU hero: framed presenter video with subtitles. Scroll past it and it docks as a mini-player. */
export function PresenterHero() {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [docked, setDocked] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [muted, setMuted] = useState(true);
  const [line, setLine] = useState(0);
  const [volume, setVolume] = useState(80);
  const userMuted = useRef(false);

  // Browsers only autoplay muted. A click is a user gesture, so: if the visitor arrived by clicking YOU (flag set by
  // the header switch) or clicks anything on this page, turn the sound on — unless they muted it themselves.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const unmute = () => {
      if (userMuted.current || !v.muted) return;
      v.muted = false;
      v.play().then(
        () => setMuted(false),
        () => {
          v.muted = true; // the browser refused; stay muted and keep the "Watch with sound" button
          setMuted(true);
        },
      );
    };
    let fromSwitch = false;
    try {
      fromSwitch = sessionStorage.getItem("sky:sound") === "1";
      sessionStorage.removeItem("sky:sound");
    } catch {}
    const activated = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
    if (fromSwitch && activated !== false) unmute();
    const onGesture = (e: Event) => {
      if ((e.target as Element | null)?.closest?.("[data-sound-toggle]")) return;
      unmute();
    };
    window.addEventListener("pointerdown", onGesture, { once: true, capture: true });
    window.addEventListener("keydown", onGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture, { capture: true });
      window.removeEventListener("keydown", onGesture, { capture: true });
    };
  }, []);

  useEffect(() => {
    const t = setInterval(() => setLine((l) => (l + 1) % SCRIPT.length), 4200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setDocked(!e!.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toggleSound = () => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    userMuted.current = v.muted;
    setMuted(v.muted);
    if (v.paused) void v.play();
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    const el = video.current;
    if (!el) return;
    el.volume = v / 100;
    const mute = v === 0;
    userMuted.current = mute;
    if (el.muted !== mute) {
      el.muted = mute;
      setMuted(mute);
    }
    if (!mute && el.paused) void el.play();
  };
  const restart = () => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    setLine(0);
    void v.play();
  };
  const close = () => {
    setDismissed(true);
    video.current?.pause();
  };
  const showDocked = docked && !dismissed;

  return (
    // No `isolate`/z-index here: the docked mini-player is position:fixed and must stack against the whole page.
    <section className="relative overflow-hidden bg-night text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={media.video.presenter.poster} alt="" className="absolute inset-0 size-full scale-110 object-cover opacity-30 blur-2xl" />
        <div className="grid-lines absolute inset-0 opacity-50" />
        <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-brand/30 blur-[130px]" />
        <div className="absolute -right-40 bottom-0 size-[460px] rounded-full bg-glow/20 blur-[130px]" />
      </div>

      <div className="wrap relative grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:py-16">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-white/80 backdrop-blur">
            <Sparkles className="size-3.5 text-glow" /> You · Business Engine
          </p>
          <h1 className="mt-5 font-display text-[40px] font-extrabold leading-[1] tracking-[-0.04em] sm:text-[52px] lg:text-[60px]">
            Your idea deserves more than <span className="font-serif font-normal italic text-gradient">someday.</span>
          </h1>
          <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-white/70">
            How many evenings have you spent planning a life you haven&apos;t started? Five steps. One storefront. Your name on the door — without
            touching your success hours.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/start" className="group inline-flex h-13 items-center gap-2 rounded-full bg-brand px-7 text-[15px] font-semibold shadow-glow transition hover:bg-brand-600 active:scale-95">
              Start your business <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <button data-sound-toggle onClick={toggleSound} className="inline-flex h-13 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 text-[15px] font-semibold backdrop-blur transition hover:border-white hover:bg-white hover:text-ink active:scale-95">
              {muted ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />} {muted ? "Watch with sound" : "Mute"}
            </button>
          </div>
          <div data-sound-toggle className="mt-6 max-w-xs text-white [--lq-checked:var(--color-glow)] [--lq-unchecked:rgb(255_255_255/0.16)]">
            <LiquidSlider
              label="Presenter volume"
              value={muted ? 0 : volume}
              onChange={changeVolume}
              start={<VolumeX className="size-4" />}
              end={volume > 50 ? <Volume2 className="size-5" /> : <Volume1 className="size-5" />}
            />
          </div>
          <div className="mt-7 grid max-w-lg grid-cols-5 gap-1.5">
            {STEPS.map((s, k) => (
              <div key={s}>
                <div className="h-1 overflow-hidden rounded-full bg-white/10">
                  <motion.div className="h-full bg-gradient-to-r from-brand to-glow" initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ delay: 0.4 + k * 0.35, duration: 0.6 }} />
                </div>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-white/55">
                  0{k + 1} {s}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-white/55">
            <span>2 months free</span>
            <span>112 business types</span>
            <span>A human on call</span>
          </p>
        </div>

        {/* Presenter frame */}
        <div ref={frame} className="relative aspect-video w-full overflow-hidden rounded-3xl bg-night-2 shadow-[0_40px_120px_-30px_rgb(20_99_255/0.7)] ring-1 ring-white/15">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media.video.presenter.poster} alt="" className="absolute inset-0 size-full object-cover" />
          <div
            className={cn(
              "overflow-hidden bg-night",
              showDocked
                ? "fixed bottom-24 right-3 z-[60] aspect-video w-[min(210px,56vw)] rounded-2xl sm:w-[300px] shadow-lift ring-1 ring-white/20 lg:bottom-6 lg:right-6"
                : "absolute inset-0 z-10",
            )}
          >
            <video
              ref={video}
              className="size-full object-cover"
              src={media.video.presenter.src}
              poster={media.video.presenter.poster}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
            />
            {showDocked ? (
              <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-night/80 to-transparent p-2">
                <span className="flex items-center gap-1.5 pl-1 font-mono text-[10px] uppercase tracking-wider">
                  <span className="size-1.5 animate-pulse rounded-full bg-sale" /> Presenter
                </span>
                <span className="flex gap-1">
                  <button data-sound-toggle onClick={toggleSound} className="grid size-7 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white hover:text-ink" aria-label={muted ? "Unmute" : "Mute"}>
                    {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                  </button>
                  <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="grid size-7 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white hover:text-ink" aria-label="Back to the presentation">
                    <Maximize2 className="size-3.5" />
                  </button>
                  <button onClick={close} className="grid size-7 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white hover:text-ink" aria-label="Close mini player">
                    <X className="size-3.5" />
                  </button>
                </span>
              </div>
            ) : (
              <>
                <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-night/70 to-transparent p-4">
                  <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
                    <span className="size-2 animate-pulse rounded-full bg-sale" /> Live · presented for you
                  </span>
                  <span className="flex gap-2">
                    <button onClick={restart} className="grid size-9 place-items-center rounded-full bg-white/15 backdrop-blur transition hover:bg-white hover:text-ink" aria-label="Replay">
                      <RotateCcw className="size-4" />
                    </button>
                    <button data-sound-toggle onClick={toggleSound} className="grid size-9 place-items-center rounded-full bg-white/15 backdrop-blur transition hover:bg-white hover:text-ink" aria-label={muted ? "Unmute" : "Mute"}>
                      {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                    </button>
                  </span>
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-night/90 via-night/40 to-transparent px-5 pb-5 pt-16 sm:px-8 sm:pb-7">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={line}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.45 }}
                      className="text-center font-display text-lg font-semibold leading-snug tracking-tight sm:text-2xl"
                    >
                      “{SCRIPT[line]}”
                    </motion.p>
                  </AnimatePresence>
                  <div className="mx-auto mt-3 flex w-fit gap-1">
                    {SCRIPT.map((_, k) => (
                      <span key={k} className={cn("h-1 rounded-full transition-all", k === line ? "w-6 bg-glow" : "w-1.5 bg-white/30")} />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
