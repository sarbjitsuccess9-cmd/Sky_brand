"use client";

import { useEffect } from "react";

/** Mounted inside a loading skeleton: while the skeleton is on screen the 20-second "still loading" screen is armed (see SlowLoader). */
export function SlowLoadHook() {
  useEffect(() => {
    const w = window as unknown as { skySlow?: { start(): void; stop(): void } };
    w.skySlow?.start();
    return () => w.skySlow?.stop();
  }, []);
  return null;
}
