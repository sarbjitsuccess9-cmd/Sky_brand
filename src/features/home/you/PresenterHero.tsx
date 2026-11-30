"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Maximize2, RotateCcw, Sparkles, Volume2, VolumeX, X } from "lucide-react";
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
    setMuted(v.muted);
    if (v.paused) void v.play();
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
    <section className="relative isolate overflow-hidden bg-night text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={media.video.presenter.poster} alt="" className="absolute inset-0 -z-20 size-full scale-110 object-cover opacity-30 blur-2xl" />
      <div className="grid-lines absolute inset-0 -z-10 opacity-50" />
      <div className="absolute -left-40 top-10 -z-10 size-[520px] rounded-full bg-brand/30 blur-[130px]" />
      <div className="absolute -right-40 bottom-0 -z-10 size-[460px] rounded-full bg-glow/20 blur-[130px]" />

      <div className="wrap grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:py-16">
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
            <button onClick={toggleSound} className="inline-flex h-13 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 text-[15px] font-semibold backdrop-blur transition hover:border-white hover:bg-white hover:text-ink active:scale-95">
              {muted ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />} {muted ? "Watch with sound" : "Mute"}
            </button>
          </div>
          <div className="mt-8 grid max-w-lg grid-cols-5 gap-1.5">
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
            <span>3 months free</span>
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
              "z-40 overflow-hidden bg-night",
              showDocked
                ? "fixed bottom-24 right-4 aspect-video w-[min(300px,70vw)] rounded-2xl shadow-lift ring-1 ring-white/20 lg:bottom-6 lg:right-6"
                : "absolute inset-0",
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
                  <button onClick={toggleSound} className="grid size-7 place-items-center rounded-full bg-white/15 backdrop-blur hover:bg-white hover:text-ink" aria-label={muted ? "Unmute" : "Mute"}>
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
                    <button onClick={toggleSound} className="grid size-9 place-items-center rounded-full bg-white/15 backdrop-blur transition hover:bg-white hover:text-ink" aria-label={muted ? "Unmute" : "Mute"}>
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
