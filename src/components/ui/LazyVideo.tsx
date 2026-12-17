"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Muted looping background clip that only starts downloading when it is about to scroll into view.
 * The poster frame is in the page from the start, so the look is the same; a clip far below the fold no longer costs megabytes on first load.
 */
export function LazyVideo({ src, poster, className }: { src: string; poster?: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return setNear(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <video ref={ref} className={className} src={near ? src : undefined} poster={poster} autoPlay muted loop playsInline preload={near ? "metadata" : "none"} />;
}
