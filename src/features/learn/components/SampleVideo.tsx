"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/** Free sample: starts playing muted as soon as it is on screen, loops, tap to unmute. Pauses when scrolled away. */
export function SampleVideo({ src, poster, className }: { src: string; poster?: string | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => (e?.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <div className={`relative overflow-hidden bg-black ${className ?? ""}`}>
      <video ref={ref} data-testid="sample-video" className="size-full object-cover" src={src} poster={poster ?? undefined} autoPlay muted={muted} loop playsInline preload="metadata" />
      <span className="absolute left-3 top-3 rounded-full bg-sale px-2.5 py-1 text-[11px] font-bold text-white">Free sample</span>
      <button type="button" onClick={() => setMuted((m) => !m)} className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-night/70 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur hover:bg-night">
        {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />} {muted ? "Tap for sound" : "Sound on"}
      </button>
    </div>
  );
}
