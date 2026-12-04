// Per-storefront design tokens (sky_storefront_themes.tokens JSON). Safe on server and client.
// Final look = TEMPLATE_DEFAULTS[slug] ← website_templates.config ← these tokens (see theme.ts → themeFor()).
import { isFontName } from "./fonts";

export const HEADER_STYLES = ["classic", "centered", "minimal", "split", "transparent", "brutal"] as const;
export const HERO_STYLES = [
  "split",
  "full",
  "editorial",
  "banner",
  "minimal",
  "cover",
  "fullbleed",
  "swiss",
  "blob",
  "brutal",
  "airy",
  "gallery",
] as const;
export const PRODUCT_LAYOUTS = ["grid", "list", "masonry", "carousel", "index", "bleed"] as const;
export const BUTTON_STYLES = ["solid", "pill", "outline", "underline", "brutal"] as const;
export const DENSITIES = ["compact", "cozy", "airy"] as const;
export const IMAGE_RATIOS = ["square", "portrait", "landscape", "tall"] as const;
export const RADII = ["none", "sm", "md", "lg", "xl"] as const;
export const STORY_STYLES = ["split", "quote", "stats"] as const;
export const TESTIMONIAL_STYLES = ["cards", "spotlight", "wall"] as const;
export const FAQ_STYLES = ["accordion", "columns"] as const;
export const CONTACT_STYLES = ["cards", "split", "minimal"] as const;

export type HeaderStyle = (typeof HEADER_STYLES)[number];
export type HeroStyle = (typeof HERO_STYLES)[number];
export type ProductLayout = (typeof PRODUCT_LAYOUTS)[number];
export type ButtonStyle = (typeof BUTTON_STYLES)[number];
export type Density = (typeof DENSITIES)[number];
export type ImageRatio = (typeof IMAGE_RATIOS)[number];
export type Radius = (typeof RADII)[number];
export type StoryStyleT = (typeof STORY_STYLES)[number];
export type TestimonialStyleT = (typeof TESTIMONIAL_STYLES)[number];
export type FaqStyleT = (typeof FAQ_STYLES)[number];
export type ContactStyleT = (typeof CONTACT_STYLES)[number];

export type ThemeTokens = {
  bg?: string;
  ink?: string;
  accent?: string;
  soft?: string;
  radius?: Radius;
  density?: Density;
  button?: ButtonStyle;
  imageRatio?: ImageRatio;
  header?: HeaderStyle;
  hero?: HeroStyle;
  productLayout?: ProductLayout;
  headingFont?: string;
  bodyFont?: string;
  headingCase?: "normal" | "upper";
  storyStyle?: StoryStyleT;
  testimonialStyle?: TestimonialStyleT;
  faqStyle?: FaqStyleT;
  contactStyle?: ContactStyleT;
};

/** Colour palettes owners can apply in one tap. */
export const PALETTES: { id: string; name: string; bg: string; ink: string; accent: string; soft: string }[] = [
  { id: "paper", name: "Paper", bg: "#fafaf7", ink: "#141414", accent: "#141414", soft: "#efeee9" },
  { id: "ivory-gold", name: "Ivory & gold", bg: "#f8f4ec", ink: "#1f1a14", accent: "#b08d57", soft: "#efe7d9" },
  { id: "noir", name: "Noir", bg: "#0b0b0c", ink: "#f4f1ea", accent: "#c8a96a", soft: "#161618" },
  { id: "ocean", name: "Ocean", bg: "#f5f9ff", ink: "#0b1a33", accent: "#1463ff", soft: "#e6efff" },
  { id: "sage", name: "Sage", bg: "#f5f6f1", ink: "#26302a", accent: "#6b8f71", soft: "#e7eae1" },
  { id: "blush", name: "Blush", bg: "#fff6f2", ink: "#2d2433", accent: "#e8857a", soft: "#ffe4da" },
  { id: "lilac", name: "Lilac", bg: "#f8f6ff", ink: "#221a3a", accent: "#7c5cff", soft: "#ece6ff" },
  { id: "terracotta", name: "Terracotta", bg: "#fbf5ef", ink: "#2a1a10", accent: "#c2552d", soft: "#f2e2d4" },
  { id: "forest", name: "Forest", bg: "#0f1a14", ink: "#eef3ec", accent: "#7fd18b", soft: "#18271e" },
  { id: "electric", name: "Electric", bg: "#06070d", ink: "#ffffff", accent: "#22d3ee", soft: "#10131f" },
  { id: "swiss-red", name: "Swiss red", bg: "#ffffff", ink: "#111111", accent: "#e30613", soft: "#f2f2f2" },
  { id: "acid", name: "Acid", bg: "#f4f1ea", ink: "#000000", accent: "#ffde00", soft: "#ffffff" },
];

const HEX = /^#[0-9a-f]{6}$/i;
const pick = <T extends string>(list: readonly T[], v: unknown): T | undefined => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined);
const hex = (v: unknown) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : undefined);

/** Validates untrusted JSON (from the editor or the DB) into clean tokens; unknown keys and bad values are dropped. */
export function parseTokens(raw: unknown): ThemeTokens {
  let o: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      const v: unknown = JSON.parse(raw);
      if (v && typeof v === "object" && !Array.isArray(v)) o = v as Record<string, unknown>;
    } catch {
      o = {};
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) o = raw as Record<string, unknown>;
  const t: ThemeTokens = {
    bg: hex(o.bg),
    ink: hex(o.ink),
    accent: hex(o.accent),
    soft: hex(o.soft),
    radius: pick(RADII, o.radius),
    density: pick(DENSITIES, o.density),
    button: pick(BUTTON_STYLES, o.button),
    imageRatio: pick(IMAGE_RATIOS, o.imageRatio),
    header: pick(HEADER_STYLES, o.header),
    hero: pick(HERO_STYLES, o.hero),
    productLayout: pick(PRODUCT_LAYOUTS, o.productLayout),
    headingFont: isFontName(o.headingFont) ? o.headingFont : undefined,
    bodyFont: isFontName(o.bodyFont) ? o.bodyFont : undefined,
    headingCase: pick(["normal", "upper"] as const, o.headingCase),
    storyStyle: pick(STORY_STYLES, o.storyStyle),
    testimonialStyle: pick(TESTIMONIAL_STYLES, o.testimonialStyle),
    faqStyle: pick(FAQ_STYLES, o.faqStyle),
    contactStyle: pick(CONTACT_STYLES, o.contactStyle),
  };
  for (const k of Object.keys(t) as (keyof ThemeTokens)[]) if (t[k] === undefined) delete t[k];
  return t;
}

/** Labels for the editor. */
export const LABELS = {
  header: { classic: "Classic", centered: "Centered logo", minimal: "Minimal", split: "Split grid", transparent: "Over the hero", brutal: "Bold frame" },
  hero: {
    split: "Split",
    full: "Full image",
    editorial: "Editorial",
    banner: "Promo banner",
    minimal: "Big type",
    cover: "Magazine cover",
    fullbleed: "Full-bleed luxe",
    swiss: "Swiss grid",
    blob: "Soft shapes",
    brutal: "Brutalist",
    airy: "Airy triptych",
    gallery: "Gallery wall",
  },
  productLayout: { grid: "Grid", list: "Editorial list", masonry: "Masonry", carousel: "Carousel", index: "Numbered index", bleed: "Edge-to-edge" },
  button: { solid: "Solid", pill: "Pill", outline: "Outline", underline: "Text link", brutal: "Hard shadow" },
  density: { compact: "Compact", cozy: "Cozy", airy: "Airy" },
  imageRatio: { square: "Square", portrait: "Portrait 4:5", landscape: "Landscape 4:3", tall: "Tall 2:3" },
  radius: { none: "Sharp", sm: "Subtle", md: "Soft", lg: "Round", xl: "Extra round" },
  storyStyle: { split: "Image + text", quote: "Big quote", stats: "Numbers strip" },
  testimonialStyle: { cards: "Cards", spotlight: "Spotlight", wall: "Wall" },
  faqStyle: { accordion: "Accordion", columns: "Two columns" },
  contactStyle: { cards: "Cards + photo", split: "Split panel", minimal: "Minimal list" },
} as const;
