// Storefront fonts (Google Fonts). Safe on server and client.
// The list mirrors db/seeds/076_storefront_themes.sql (sky_fonts) — the DB copy is what the editor offers;
// this copy is the fallback and the source for CSS fallbacks per category.

export type FontCategory = "sans" | "serif" | "display" | "mono" | "script";
export type FontDef = { family: string; category: FontCategory; weights: string };

export const FONTS: FontDef[] = [
  // Sans
  { family: "Inter", category: "sans", weights: "400;500;600;700;800" },
  { family: "Inter Tight", category: "sans", weights: "400;500;600;700;800" },
  { family: "Manrope", category: "sans", weights: "400;500;600;700;800" },
  { family: "DM Sans", category: "sans", weights: "400;500;600;700" },
  { family: "Plus Jakarta Sans", category: "sans", weights: "400;500;600;700;800" },
  { family: "Outfit", category: "sans", weights: "300;400;500;600;700" },
  { family: "Poppins", category: "sans", weights: "400;500;600;700" },
  { family: "Montserrat", category: "sans", weights: "400;500;600;700" },
  { family: "Nunito", category: "sans", weights: "400;600;700;800" },
  { family: "Work Sans", category: "sans", weights: "400;500;600;700" },
  { family: "Archivo", category: "sans", weights: "400;500;600;700;800;900" },
  { family: "Space Grotesk", category: "sans", weights: "400;500;600;700" },
  { family: "Sora", category: "sans", weights: "400;500;600;700;800" },
  { family: "Urbanist", category: "sans", weights: "400;500;600;700;800" },
  { family: "Hind", category: "sans", weights: "400;500;600;700" },
  // Serif
  { family: "Playfair Display", category: "serif", weights: "400;500;600;700;800" },
  { family: "Cormorant Garamond", category: "serif", weights: "400;500;600;700" },
  { family: "Fraunces", category: "serif", weights: "400;500;600;700;800" },
  { family: "DM Serif Display", category: "serif", weights: "400" },
  { family: "Libre Baskerville", category: "serif", weights: "400;700" },
  { family: "Lora", category: "serif", weights: "400;500;600;700" },
  { family: "Source Serif 4", category: "serif", weights: "400;600;700" },
  { family: "Instrument Serif", category: "serif", weights: "400" },
  { family: "Marcellus", category: "serif", weights: "400" },
  // Display
  { family: "Syne", category: "display", weights: "500;600;700;800" },
  { family: "Bricolage Grotesque", category: "display", weights: "400;500;600;700;800" },
  { family: "Archivo Black", category: "display", weights: "400" },
  { family: "Bebas Neue", category: "display", weights: "400" },
  { family: "Unbounded", category: "display", weights: "400;500;600;700;800" },
  // Mono
  { family: "JetBrains Mono", category: "mono", weights: "400;500;700" },
  { family: "IBM Plex Mono", category: "mono", weights: "400;500;600;700" },
  { family: "Space Mono", category: "mono", weights: "400;700" },
  // Script
  { family: "Caveat", category: "script", weights: "400;600;700" },
  { family: "Dancing Script", category: "script", weights: "400;600;700" },
];

export const FONT_PAIRINGS: { id: string; name: string; heading: string; body: string; mood: string }[] = [
  { id: "modern", name: "Modern clean", heading: "Inter Tight", body: "Inter", mood: "Crisp, confident, tech-friendly" },
  { id: "editorial", name: "Editorial", heading: "Playfair Display", body: "Source Serif 4", mood: "Magazine, storytelling" },
  { id: "luxe", name: "Luxe", heading: "Cormorant Garamond", body: "Montserrat", mood: "Jewellery, fashion, premium" },
  { id: "swiss", name: "Swiss", heading: "Archivo", body: "Inter", mood: "Grid, precise, architectural" },
  { id: "soft", name: "Soft & friendly", heading: "Fraunces", body: "Nunito", mood: "Beauty, kids, wellness" },
  { id: "brutal", name: "Brutalist", heading: "Archivo Black", body: "Space Mono", mood: "Streetwear, bold drops" },
  { id: "nordic", name: "Nordic", heading: "Manrope", body: "Manrope", mood: "Home, calm, airy" },
  { id: "gallery", name: "Gallery", heading: "Syne", body: "DM Sans", mood: "Art, photography, design" },
  { id: "classic", name: "Classic", heading: "Libre Baskerville", body: "Lora", mood: "Heritage, books, tea" },
  { id: "startup", name: "Startup", heading: "Plus Jakarta Sans", body: "DM Sans", mood: "SaaS, services, agencies" },
  { id: "poster", name: "Poster", heading: "Bebas Neue", body: "Work Sans", mood: "Food, events, fitness" },
  { id: "craft", name: "Handmade", heading: "Caveat", body: "Outfit", mood: "Crafts, bakery, gifts" },
  { id: "future", name: "Future", heading: "Unbounded", body: "Sora", mood: "EV, gadgets, gaming" },
  { id: "elegant", name: "Elegant serif", heading: "Instrument Serif", body: "Inter", mood: "Minimal luxury, studios" },
];

const FALLBACK: Record<FontCategory, string> = {
  sans: "ui-sans-serif, system-ui, sans-serif",
  serif: "ui-serif, Georgia, serif",
  display: "ui-sans-serif, system-ui, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
  script: "cursive",
};

const BY_FAMILY = new Map(FONTS.map((f) => [f.family, f]));

export const isKnownFont = (family: string | undefined | null): family is string => !!family && BY_FAMILY.has(family);
/** Any plausible Google Fonts family name (staff can add fonts to sky_fonts without a code change). */
export const isFontName = (family: unknown): family is string => typeof family === "string" && /^[A-Za-z0-9][A-Za-z0-9 ]{1,59}$/.test(family);

/** CSS font-family value with a sensible fallback. */
export function fontStack(family: string): string {
  const f = BY_FAMILY.get(family);
  return `"${family}", ${FALLBACK[f?.category ?? "sans"]}`;
}

/** One Google Fonts stylesheet for just the families in use (no global font bloat). */
export function googleFontsHref(families: (string | undefined | null)[], regularOnly = false): string | null {
  const uniq = [...new Set(families.filter(isFontName))];
  if (!uniq.length) return null;
  const q = uniq
    .map((fam) => {
      const name = encodeURIComponent(fam).replace(/%20/g, "+");
      const w = BY_FAMILY.get(fam)?.weights; // unknown (DB-only) fonts load their regular weight
      return regularOnly || !w ? `family=${name}` : `family=${name}:wght@${w}`;
    })
    .join("&");
  return `https://fonts.googleapis.com/css2?${q}&display=swap`;
}
