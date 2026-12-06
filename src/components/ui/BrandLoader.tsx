"use client";

import { useCallback, useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { BodyPortal } from "@/components/layout/HeaderClient";
import { isChimeMuted, playChime, setChimeMuted, unlockAudio } from "./brandSound";

export { playChime, unlockAudio, isChimeMuted, setChimeMuted } from "./brandSound";

/* Full-screen Sky Brand logo animation: the S draws itself, a glow ring spins, a gradient sweeps over the name.
   <BrandLoader open={busy} onDone={() => setBusy(false)} />   (renders through BodyPortal, so no transform/blur parent traps it)
   playChime() / unlockAudio() come from ./brandSound (call unlockAudio inside the click or submit handler). */

const CSS = `
.sbl{position:fixed;inset:0;z-index:1100;display:grid;place-items:center;overflow:hidden;background:#05070d;color:#fff;animation:sbl-in .35s ease both}
.sbl[data-leaving="1"]{animation:sbl-out .45s ease both}
.sbl-glow{position:absolute;width:70vmin;height:70vmin;border-radius:50%;background:radial-gradient(closest-side,rgba(34,211,238,.38),rgba(20,99,255,.22) 55%,transparent);filter:blur(10px);animation:sbl-glow 2s ease-in-out both}
.sbl-stage{position:relative;display:grid;place-items:center;gap:22px;text-align:center}
.sbl-logo{position:relative;width:132px;height:132px;display:grid;place-items:center}
.sbl-ring{position:absolute;inset:-14px;border-radius:50%;background:conic-gradient(from 0deg,transparent 0 30%,#22d3ee,#1463ff,transparent 80%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));animation:sbl-spin 1.4s cubic-bezier(.5,.1,.3,1) both,sbl-fade-in .4s ease both}
.sbl-tile{animation:sbl-pop .6s cubic-bezier(.2,.9,.3,1.2) both}
.sbl-s{stroke-dasharray:1;stroke-dashoffset:1;animation:sbl-draw 1s .35s cubic-bezier(.6,0,.2,1) forwards}
.sbl-dot{transform-origin:35.6px 34.6px;animation:sbl-dot .5s 1.2s cubic-bezier(.2,1.6,.4,1) both}
.sbl-name{font-family:var(--font-display,inherit);font-weight:800;font-size:clamp(26px,6vw,40px);letter-spacing:.04em;background:linear-gradient(100deg,#fff 0 35%,#22d3ee 48%,#fff 60% 100%);background-size:260% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:sbl-sweep 1.4s .9s ease-in-out both,sbl-rise .6s .7s ease both}
.sbl-sub{font-size:14px;letter-spacing:.18em;text-transform:uppercase;color:rgba(255,255,255,.6);animation:sbl-rise .6s 1s ease both}
.sbl-bar{position:absolute;left:0;bottom:0;height:3px;background:linear-gradient(90deg,#1463ff,#22d3ee);transform-origin:left;animation:sbl-bar var(--sbl-d,2s) linear both}
.sbl-mute{position:absolute;right:16px;top:calc(env(safe-area-inset-top,0px) + 16px);display:flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);font-size:12px;font-weight:600;color:#fff}
@keyframes sbl-in{from{opacity:0}to{opacity:1}}
@keyframes sbl-out{to{opacity:0;transform:scale(1.03)}}
@keyframes sbl-glow{0%{opacity:0;transform:scale(.6)}50%{opacity:1}100%{opacity:.85;transform:scale(1.05)}}
@keyframes sbl-spin{from{transform:rotate(-120deg) scale(.8)}to{transform:rotate(300deg) scale(1)}}
@keyframes sbl-fade-in{from{opacity:0}to{opacity:1}}
@keyframes sbl-pop{from{opacity:0;transform:scale(.6) rotate(-8deg)}to{opacity:1;transform:none}}
@keyframes sbl-draw{to{stroke-dashoffset:0}}
@keyframes sbl-dot{from{opacity:0;transform:scale(0)}to{opacity:1;transform:scale(1)}}
@keyframes sbl-sweep{from{background-position:130% 0}to{background-position:-30% 0}}
@keyframes sbl-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes sbl-bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){
.sbl,.sbl *{animation-duration:.01s!important;animation-delay:0s!important}
.sbl-s{stroke-dashoffset:0}
}`;

export function BrandLoader({ open, onDone, duration = 2000, title = "Sky Brand", subtitle = "One world. Many possibilities.", showMute = true }: { open: boolean; onDone?: () => void; duration?: number; title?: string; subtitle?: string; showMute?: boolean }) {
  const [leaving, setLeaving] = useState(false);
  const [muted, setMuted] = useState(false);
  useEffect(() => setMuted(isChimeMuted()), [open]);
  useEffect(() => {
    if (!open) return;
    setLeaving(false);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const total = reduce ? Math.min(duration, 1100) : Math.min(Math.max(duration, 1600), 2200);
    const a = setTimeout(() => setLeaving(true), total - 450);
    const b = setTimeout(() => onDone?.(), total);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      document.body.style.overflow = prev;
    };
  }, [open, duration, onDone]);
  if (!open) return null;
  return (
    <BodyPortal>
      <style>{CSS}</style>
      <div className="sbl" data-leaving={leaving ? 1 : 0} role="status" aria-live="polite" aria-label={`${title}. ${subtitle}`} style={{ ["--sbl-d" as string]: `${duration}ms` }}>
        <div className="sbl-glow" aria-hidden />
        <div className="sbl-stage">
          <div className="sbl-logo" aria-hidden>
            <span className="sbl-ring" />
            <svg viewBox="0 0 48 48" width="132" height="132" fill="none">
              <defs>
                <linearGradient id="sbl-g" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#85ADFF" />
                  <stop offset=".45" stopColor="#1463FF" />
                  <stop offset="1" stopColor="#22D3EE" />
                </linearGradient>
              </defs>
              <rect className="sbl-tile" width="48" height="48" rx="14" fill="#0b1226" stroke="rgba(255,255,255,.12)" />
              <path className="sbl-s" pathLength={1} d="M33.5 15.2c-2.3-2.1-5.6-3.4-9.3-3.4-5.7 0-9.9 3-9.9 7.6 0 4.5 3.7 6.3 9.5 7.5 4.5.9 6.1 1.9 6.1 3.8 0 2.1-2.3 3.5-5.8 3.5-3.5 0-6.6-1.4-8.8-3.7" stroke="url(#sbl-g)" strokeWidth="4.6" strokeLinecap="round" />
              <circle className="sbl-dot" cx="35.6" cy="34.6" r="2.9" fill="#22D3EE" />
            </svg>
          </div>
          <p className="sbl-name">{title.toUpperCase()}</p>
          <p className="sbl-sub">{subtitle}</p>
        </div>
        {showMute && (
          <button
            type="button"
            className="sbl-mute"
            onClick={() => {
              setChimeMuted(!muted);
              setMuted(!muted);
            }}
            aria-pressed={muted}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />} {muted ? "Sound off" : "Sound on"}
          </button>
        )}
        <span className="sbl-bar" aria-hidden />
      </div>
    </BodyPortal>
  );
}

/** Small speaker switch for settings screens. */
export function ChimeToggle({ className }: { className?: string }) {
  const [muted, setMuted] = useState(false);
  useEffect(() => setMuted(isChimeMuted()), []);
  return (
    <button
      type="button"
      className={className ?? "inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold"}
      aria-pressed={!muted}
      onClick={() => {
        setChimeMuted(!muted);
        setMuted(!muted);
        if (muted) {
          unlockAudio();
          void playChime();
        }
      }}
    >
      {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />} Welcome chime {muted ? "off" : "on"}
    </button>
  );
}

/* New network ID flow: the sign-up form calls markNewMemberSignup() inside its submit handler (that is the user gesture,
   so the audio is unlocked); the dashboard mounts <NewMemberLoader/> which shows the loader + chime once. */
const FLAG = "sky:new-member";
export function markNewMemberSignup() {
  unlockAudio();
  try {
    sessionStorage.setItem(FLAG, String(Date.now()));
  } catch {}
}

export function NewMemberLoader() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      const at = Number(sessionStorage.getItem(FLAG));
      sessionStorage.removeItem(FLAG);
      if (at && Date.now() - at < 180_000) {
        setOpen(true);
        void playChime();
      }
    } catch {}
  }, []);
  const done = useCallback(() => setOpen(false), []);
  return <BrandLoader open={open} onDone={done} title="Welcome to Sky Brand" subtitle="Your member ID is ready" duration={2100} />;
}
