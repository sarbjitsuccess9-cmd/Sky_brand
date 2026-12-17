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
  // The script font's swashes (the flipped S, the tail of "y") overflow a 1-line-high box, and `background-clip:text` paints only
  // inside that box — that is what cut the logo in half. Each gradient glyph therefore gets vertical/horizontal padding that is
  // cancelled by an equal negative margin: same layout size, nothing clipped. Whole row is `overflow-visible` + vertically centred.
  return (
    <span className={cn("logo-font flex items-center overflow-visible text-[34px] leading-none sm:text-[40px]", className)} aria-hidden>
      <span className={cn("inline-block rotate-180 px-[0.14em] py-[0.32em] -ml-[0.14em] -mr-[0.22em] -my-[0.32em] leading-none", grad)}>S</span>
      <span className={cn("inline-block pl-[0.045em] pr-[0.14em] py-[0.32em] -mr-[0.14em] -my-[0.32em] leading-none", grad)}>ky</span>
      <span className={cn("ml-0.5 mt-[0.18em] self-center text-[0.76em]", dark ? "text-white" : "text-ink")}>-brand</span>
    </span>
  );
}

/** The round "S" mark (the brand icon / favicon) — panel headers, loaders, certificates. */
export function Mark({ className }: { className?: string }) {
  return <img src="/media/brand/mark-round.webp" alt="" width={64} height={64} decoding="async" className={cn("rounded-full object-contain", className)} aria-hidden />;
}
