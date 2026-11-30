import { useId } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Sky Brand logo as inline SVG so it can switch colours on dark backgrounds. */
export function Logo({ dark, compact, className, href = "/" }: { dark?: boolean; compact?: boolean; className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("flex shrink-0 items-center gap-2.5", className)} aria-label="Sky Brand home">
      <Mark className="size-9 sm:size-10" />
      {!compact && (
        <span className="leading-none max-[419px]:hidden">
          <span className={cn("block font-display text-[19px] font-extrabold tracking-[-0.03em] sm:text-[21px]", dark ? "text-white" : "text-ink")}>
            SKY BRAND
          </span>
          <span className={cn("mt-0.5 hidden text-[8.5px] font-semibold tracking-[0.16em] sm:block", dark ? "text-white/55" : "text-muted")}>
            ONE WORLD. MANY POSSIBILITIES.
          </span>
        </span>
      )}
    </Link>
  );
}

export function Mark({ className }: { className?: string }) {
  // Unique gradient id per instance: a shared id breaks every other copy when the first one is hidden.
  const gid = `sky-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#85ADFF" />
          <stop offset=".45" stopColor="#1463FF" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="#05070D" />
      <path
        d="M33.5 15.2c-2.3-2.1-5.6-3.4-9.3-3.4-5.7 0-9.9 3-9.9 7.6 0 4.5 3.7 6.3 9.5 7.5 4.5.9 6.1 1.9 6.1 3.8 0 2.1-2.3 3.5-5.8 3.5-3.5 0-6.6-1.4-8.8-3.7"
        stroke={`url(#${gid})`}
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <circle cx="35.6" cy="34.6" r="2.9" fill="#22D3EE" />
    </svg>
  );
}
