import type { CSSProperties, ReactNode } from "react";

/**
 * Fade + rise into view. Pure CSS (scroll-driven `animation-timeline: view()` in globals.css): no JavaScript, no hydration cost,
 * and the content is visible in the server HTML — browsers without support simply show it with no animation.
 */
export function Reveal({
  children,
  y = 24,
  className,
  as = "div",
  "data-sec": dataSec,
}: {
  children: ReactNode;
  /** Kept so existing call sites compile; scroll-driven animation has no per-element delay. */
  delay?: number;
  y?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
  /** Home section key — lets the intent CSS re-order it (src/features/intent/config.ts). */
  "data-sec"?: string;
}) {
  const Tag = as;
  return (
    <Tag className={className ? `reveal ${className}` : "reveal"} data-sec={dataSec} style={{ "--ry": `${y}px` } as CSSProperties}>
      {children}
    </Tag>
  );
}
