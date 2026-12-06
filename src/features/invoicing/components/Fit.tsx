"use client";

import { useEffect, useRef, useState } from "react";

/** Scales a fixed-width document (A4 = 794px) down to fit its container — used for previews and phones. Prints at full size. */
export function Fit({ children, width = 794, className }: { children: React.ReactNode; width?: number; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(1);
  const [h, setH] = useState<number | undefined>(undefined);
  useEffect(() => {
    const el = outer.current, inn = inner.current;
    if (!el || !inn) return;
    const calc = () => {
      const k = Math.min(1, el.clientWidth / Math.max(1, inn.scrollWidth || width));
      setS(k);
      setH(inn.offsetHeight * k);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    ro.observe(inn);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={outer} className={`fit-outer ${className ?? ""}`} style={{ height: h, overflow: "hidden" }}>
      <div ref={inner} className="fit-inner" style={{ width: "max-content", transform: `scale(${s})`, transformOrigin: "top left", margin: s >= 1 ? "0 auto" : 0 }}>
        {children}
      </div>
    </div>
  );
}
