import { useId } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Sky-brand wordmark: a flipped gradient "S", "ky" in the same gradient, then "-brand" — all set in the Betanty font
 * (put the licensed font file in public/fonts/, see public/fonts/README.md). Until the file is there a script/serif fallback is shown.
 * `dark` = for dark backgrounds (lighter gradient, white "-brand"). `compact` = just the flipped S tile.
 */
export function Logo({ dark, compact, className, href = "/" }: { dark?: boolean; compact?: boolean; className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("flex shrink-0 items-center", className)} aria-label="Sky-brand home">
      {compact ? <Mark className="size-9 sm:size-10" /> : <Wordmark dark={dark} />}
    </Link>
  );
}

export function Wordmark({ dark, className }: { dark?: boolean; className?: string }) {
  const grad = dark ? "logo-grad-dark" : "logo-grad";
  return (
    <span className={cn("logo-font flex items-center text-[34px] leading-none sm:text-[40px]", className)} aria-hidden>
      <span className={cn("inline-block rotate-180", grad)}>S</span>
      <span className={grad}>ky</span>
      <span className={cn("ml-0.5 mt-[0.18em] self-center text-[0.76em]", dark ? "text-white" : "text-ink")}>-brand</span>
    </span>
  );
}

/** The flipped gradient "S" on a dark tile — used where only a small mark fits (panel headers, app icon, loaders). */
export function Mark({ className }: { className?: string }) {
  // Unique gradient id per instance: a shared id breaks every other copy when the first one is hidden.
  const gid = `sky-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="10" y1="40" x2="38" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#26A5EC" />
          <stop offset="1" stopColor="#7CC4FF" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="#05070D" />
      <text x="24" y="24" textAnchor="middle" dominantBaseline="central" fontSize="38" fill={`url(#${gid})`} className="logo-font" transform="rotate(180 24 24)">
        S
      </text>
    </svg>
  );
}
