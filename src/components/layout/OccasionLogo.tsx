"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { useOccasion } from "@/features/occasions/components/OccasionProvider";
import { OccasionMark, OccasionWordmark } from "./OccasionWordmark";

/**
 * Drop-in for <Logo />: the Sky-brand wordmark, themed for today's occasion when one is on (decided in the browser from a small slice
 * embedded in the cached page, so the page itself stays cacheable). Same props as Logo. Outside an <OccasionProvider> it is the plain logo.
 */
export function OccasionLogo({ dark, compact, className, href = "/" }: { dark?: boolean; compact?: boolean; className?: string; href?: string }) {
  const { logoItem } = useOccasion();
  const m = logoItem?.motif ?? null;
  return (
    <Link href={href} className={cn("flex shrink-0 items-center", className)} aria-label={logoItem ? `Sky-brand home · ${logoItem.name}` : "Sky-brand home"} data-occ={logoItem?.slug}>
      {compact ? <OccasionMark motif={m} dark={dark} className="size-9 sm:size-10" /> : <OccasionWordmark motif={m} dark={dark} a={logoItem?.a} b={logoItem?.b} year={logoItem ? Number(logoItem.start.slice(0, 4)) : undefined} />}
    </Link>
  );
}
