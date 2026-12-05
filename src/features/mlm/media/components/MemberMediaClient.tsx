"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Lock, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { recordAdImpressionAction, recordVideoProgressAction } from "../actions";
import type { AdRow, Playlist } from "../queries";

type V = Playlist["videos"][number];

/** 'Welcome to Sky Brand' series. Starts silent on the poster; a tap plays it with sound. After a video is watched to the end it is
 *  marked watched for this member and the panel moves on to the next video in the admin's order. */
export function WelcomeVideoPanel({ initial }: { initial: Playlist }) {
  const [pl, setPl] = useState(initial);
  const [sel, setSel] = useState<number | null>(initial.current?.id ?? null);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [showText, setShowText] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const lastSave = useRef(0);
  const video = pl.videos.find((v) => v.id === sel) ?? pl.current;
  const idx = video ? pl.videos.indexOf(video) : 0;
  const firstOpen = pl.videos.findIndex((v) => !v.completed); // videos after this one stay locked until it is watched
  const nextVideo = pl.videos.slice(idx + 1).find((v) => !v.completed) ?? null;

  // switch video: back to the silent poster
  useEffect(() => {
    setStarted(false);
    setFinished(false);
  }, [sel]);
  if (!video) return null;

  const pick = (v: V, i: number) => {
    if (firstOpen !== -1 && i > firstOpen) return;
    setSel(v.id);
  };
  const play = () => {
    const el = ref.current;
    if (!el) return;
    el.muted = false; // the tap is the user gesture: sound on
    setStarted(true);
    void el.play().catch(() => {
      el.muted = true; // browser refused sound: play silent instead of failing
      void el.play();
    });
  };
  const save = (completed: boolean) => {
    const el = ref.current;
    if (!el) return Promise.resolve(undefined);
    return recordVideoProgressAction({ videoId: video.id, position: el.currentTime || 0, completed });
  };

  return (
    <section className="grid gap-4 rounded-[2rem] border border-white/10 bg-white/[0.04] p-3 backdrop-blur sm:p-4 lg:grid-cols-[1.5fr_1fr]" aria-label="Welcome to Sky Brand">
      <div>
        <div className="relative aspect-video overflow-hidden rounded-3xl bg-black">
          <video
            ref={ref}
            key={video.id}
            src={video.video_url}
            poster={video.poster_url ?? undefined}
            muted
            playsInline
            preload="metadata"
            controls={started}
            className="size-full object-cover"
            onLoadedMetadata={(e) => {
              const t = e.currentTarget;
              if (video.position > 5 && !video.completed && video.position < t.duration - 5) t.currentTime = video.position;
            }}
            onTimeUpdate={(e) => {
              if (Date.now() - lastSave.current > 12_000 && !e.currentTarget.paused) {
                lastSave.current = Date.now();
                void save(false);
              }
            }}
            onPause={(e) => !e.currentTarget.ended && started && void save(false)}
            onEnded={async () => {
              setFinished(true);
              const r = await save(true);
              if (r?.playlist) setPl(r.playlist);
            }}
          />
          {!started && (
            <button type="button" onClick={play} className="group absolute inset-0 grid place-items-center bg-gradient-to-t from-black/85 via-black/35 to-black/25" aria-label={`Play ${video.title} with sound`}>
              <span className="grid size-20 place-items-center rounded-full bg-white text-ink shadow-glow transition group-hover:scale-105">
                <Play className="ml-1 size-8 fill-current" />
              </span>
              <span className="absolute bottom-4 left-5 right-5 text-left">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-glow">
                  Part {idx + 1} of {pl.videos.length} {video.completed && "· watched"}
                </span>
                <span className="mt-1 block font-display text-xl font-extrabold leading-tight sm:text-3xl">{video.title}</span>
                <span className="mt-1 flex items-center gap-1.5 text-[12px] text-white/70">
                  <VolumeX className="size-3.5" /> Tap to play with sound
                </span>
              </span>
            </button>
          )}
          {finished && (
            <div className="absolute inset-0 grid place-items-center bg-[#060a14]/85 p-6 text-center backdrop-blur-sm">
              <div>
                <p className="grid mx-auto size-12 place-items-center rounded-full bg-ok/20 text-[#6ee7a0]"><Check className="size-6" /></p>
                <p className="mt-3 font-display text-xl font-bold">{nextVideo ? "Watched. Nice." : "You've watched the whole series."}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {nextVideo && (
                    <button onClick={() => setSel(nextVideo.id)} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-ink hover:bg-glow">
                      Up next: {nextVideo.title.length > 30 ? `${nextVideo.title.slice(0, 29)}…` : nextVideo.title}
                    </button>
                  )}
                  <button onClick={play} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-[14px] font-semibold hover:bg-white/10">
                    <RotateCcw className="size-4" /> Watch again
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="px-1.5 pb-1 pt-3">
          <h2 className="font-display text-lg font-bold sm:text-xl">{video.title}</h2>
          {video.summary && <p className="mt-0.5 text-[14px] text-white/65">{video.summary}</p>}
          {video.transcript && (
            <>
              <button type="button" onClick={() => setShowText(!showText)} aria-expanded={showText} className="mt-2 flex items-center gap-1 text-[13px] font-semibold text-glow">
                Read along (captions) <ChevronDown className={cn("size-4 transition", showText && "rotate-180")} />
              </button>
              {showText && <p className="mt-2 rounded-2xl bg-white/5 p-3.5 text-[13.5px] leading-relaxed text-white/75">{video.transcript}</p>}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col rounded-3xl bg-white/[0.04] p-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-glow">Welcome series</p>
        <h3 className="mt-1 font-display text-xl font-extrabold leading-tight">Your network grows <span className="font-serif font-normal italic text-gradient">upward.</span></h3>
        <p className="mt-1.5 text-[13px] text-white/60">Not a top-down pyramid: you stand at the base and everyone you help start lifts the whole tree. {pl.watched} of {pl.videos.length} watched.</p>
        <ol className="mt-3 space-y-1.5">
          {pl.videos.map((v, i) => {
            const locked = firstOpen !== -1 && i > firstOpen;
            return (
              <li key={v.id}>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => pick(v, i)}
                  aria-current={v.id === video.id}
                  className={cn("flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition", v.id === video.id ? "border-glow/60 bg-glow/10" : "border-white/10 hover:bg-white/5", locked && "cursor-not-allowed opacity-50")}
                >
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-bold", v.completed ? "bg-ok/20 text-[#6ee7a0]" : "bg-white/10")}>{v.completed ? <Check className="size-4" /> : locked ? <Lock className="size-3.5" /> : i + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{v.title}</span>
                    <span className="block text-[12px] text-white/50">{v.completed ? "Watched" : locked ? "Unlocks after the one before" : v.position > 5 ? "Continue where you left off" : "Up next"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Ad slots. Each ad counts one impression per browser session once half of it is on screen; clicks go through /network/ad/[id]. */
export function AdSlots({ ads }: { ads: AdRow[] }) {
  if (!ads.length) return null;
  return (
    <section aria-label="From Sky Brand" className={cn("grid gap-3", ads.length > 1 && "md:grid-cols-2", ads.length > 2 && "xl:grid-cols-3")}>
      {ads.map((a) => (
        <AdCard key={a.id} ad={a} />
      ))}
    </section>
  );
}

function AdCard({ ad }: { ad: AdRow }) {
  const box = useRef<HTMLAnchorElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const key = `sky:ad-imp:${ad.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {}
    const io = new IntersectionObserver(
      (e) => {
        if (e[0]?.isIntersecting) {
          try {
            sessionStorage.setItem(key, "1");
          } catch {}
          void recordAdImpressionAction(ad.id);
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ad.id]);
  const href = ad.link_url ? `/network/ad/${ad.id}` : undefined;
  return (
    <div className="group relative overflow-hidden rounded-3xl border border-white/10 bg-night-2">
      <a ref={box} href={href} className="relative block aspect-[16/7]" aria-label={ad.title}>
        {ad.kind === "video" && ad.video_url ? (
          <video ref={vid} src={ad.video_url} poster={ad.image_url ?? undefined} muted autoPlay loop playsInline className="size-full object-cover" />
        ) : (
          ad.image_url && <img src={ad.image_url} alt="" className="size-full object-cover transition duration-700 group-hover:scale-105" />
        )}
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white/80 backdrop-blur">Sky Brand</span>
        <span className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3">
          <span className="font-display text-[17px] font-extrabold leading-tight sm:text-xl">{ad.title}</span>
          {href && <span className="shrink-0 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-ink">{ad.cta || "Learn more"}</span>}
        </span>
      </a>
      {ad.kind === "video" && (
        <button
          type="button"
          onClick={() => {
            const v = vid.current;
            if (!v) return;
            v.muted = !muted; // sound only after the member taps
            setMuted(!muted);
          }}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-black/50 backdrop-blur"
          aria-label={muted ? "Turn sound on" : "Mute"}
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
      )}
    </div>
  );
}
