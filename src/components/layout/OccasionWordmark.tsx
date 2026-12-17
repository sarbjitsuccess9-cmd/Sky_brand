import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { motifArt, motifHero, motifTheme } from "@/features/occasions/art/motifs";
import { Mark, Wordmark } from "./Logo";

const HEX = /^#[0-9a-fA-F]{6}$/;
/**
 * The art is authored in a 329x100 "ink" space; the site's global `font-size-adjust: from-font` draws the Betanty glyphs about 1.284x
 * larger than that, inside a 4.225em x 1em box. This maps the authored space onto the real glyphs (measured in the browser).
 */
const ART_FIT = "translate(0 50) scale(1.284) translate(0 -50)";

/**
 * The Sky-brand wordmark dressed for an occasion: the same readable wordmark (components/layout/Logo.tsx) with a colour theme
 * and a layer of hand-drawn art laid over it (src/features/occasions/art). Pure markup (no hooks), so it renders in server pages
 * (the /occasions gallery, admin previews) and in the client island (OccasionLogo) alike. `motif` empty → the plain wordmark.
 */
export function OccasionWordmark({ motif, dark, year, a, b, className, still }: { motif?: string | null; dark?: boolean; year?: number; a?: string | null; b?: string | null; className?: string; still?: boolean }) {
  if (!motif) return <Wordmark dark={dark} className={className} />;
  const th = motifTheme(motif);
  const over: [string, string] | null = a && b && HEX.test(a) && HEX.test(b) ? [a, b] : null;
  const s = over ?? th?.s;
  const k = over ?? th?.k ?? (over ? over : undefined);
  const tb = over ? undefined : th?.b;
  const vars: Record<string, string> = {};
  if (s) { vars["--oc-s1"] = s[0]; vars["--oc-s2"] = s[1]; }
  if (k) { vars["--oc-k1"] = k[0]; vars["--oc-k2"] = k[1]; }
  if (tb) vars["--oc-b"] = tb;
  const art = motifArt(motif, { dark: !!dark, year: year ?? new Date().getFullYear() });
  return (
    <span className={cn("occ-themed", still && "occ-still")} data-motif={motif} data-ts={s ? "" : undefined} data-tk={k ? "" : undefined} data-tb={tb ? "" : undefined} data-dark={dark ? "" : undefined} style={vars as CSSProperties}>
      <Wordmark dark={dark} className={className} />
      <svg className="occ-art" viewBox="0 0 422.5 100" aria-hidden>
        <g transform={ART_FIT} dangerouslySetInnerHTML={{ __html: art }} />
      </svg>
    </span>
  );
}

/** The round "S" mark with the day's small badge in its corner (compact header, app, loaders). */
export function OccasionMark({ motif, className, dark }: { motif?: string | null; className?: string; dark?: boolean }) {
  if (!motif) return <Mark className={className} />;
  const hero = motifHero(motif, { dark: !!dark, year: new Date().getFullYear() });
  return (
    <span className="relative inline-block">
      <Mark className={className} />
      <svg className="occ-mark-badge" viewBox="-17 -17 34 34" aria-hidden>
        <circle r="16" fill="#fff" stroke="rgb(0 30 90 / .14)" strokeWidth="1" />
        <g transform="scale(.68)" dangerouslySetInnerHTML={{ __html: hero }} />
      </svg>
    </span>
  );
}
