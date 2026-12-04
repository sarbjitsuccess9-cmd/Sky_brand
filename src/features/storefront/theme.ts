// Turns website_templates.config (+ the owner's design tokens) into the look used by /store/[slug],
// the editor preview and the wizard preview. Safe on server and client.
import { fontStack, FONTS, googleFontsHref } from "./fonts";
import type { ButtonStyle, ContactStyleT, Density, FaqStyleT, HeaderStyle, ImageRatio, ProductLayout, StoryStyleT, TestimonialStyleT, ThemeTokens } from "./tokens";

export type TemplateConfig = {
  bg: string;
  ink: string;
  accent: string;
  soft: string;
  font: "sans" | "display" | "serif";
  hero:
    | "split"
    | "full"
    | "editorial"
    | "banner"
    | "catalogue"
    | "industrial"
    | "menu"
    | "services"
    | "tech"
    | "pharmacy"
    | "minimal"
    | "cover"
    | "fullbleed"
    | "swiss"
    | "blob"
    | "brutal"
    | "airy"
    | "gallery";
  radius: "none" | "sm" | "md" | "lg" | "xl";
  /** Industry kits: how the products section renders (price/MOQ table, menu, service packages, pricing plans). */
  layout?: "grid" | "table" | "menu" | "services" | "plans";
  /** Which enquiry form the contact section shows (saved to sky_store_enquiries). */
  enquiry?: "quote" | "table" | "booking" | "demo" | "prescription";
  // Design tokens (also settable per store — see tokens.ts)
  header?: HeaderStyle;
  productLayout?: ProductLayout;
  button?: ButtonStyle;
  density?: Density;
  imageRatio?: ImageRatio;
  headingFont?: string;
  bodyFont?: string;
  headingCase?: "normal" | "upper";
  storyStyle?: StoryStyleT;
  testimonialStyle?: TestimonialStyleT;
  faqStyle?: FaqStyleT;
  contactStyle?: ContactStyleT;
};

export type StoreTheme = Omit<TemplateConfig, "header" | "productLayout" | "button" | "density" | "imageRatio" | "headingCase"> & {
  slug: string;
  dark: boolean;
  onAccent: string; // text colour that reads on the accent
  vars: Record<string, string>;
  /** data-* attributes on the store root: button style, density, image ratio, heading case (see storefront.css). */
  attrs: Record<string, string>;
  fontClass: string;
  headingClass: string;
  card: string; // rounded class for cards
  pill: string; // rounded class for buttons
  header: HeaderStyle;
  productLayout: ProductLayout;
  button: ButtonStyle;
  density: Density;
  imageRatio: ImageRatio;
  headingCase: "normal" | "upper";
  fontHref: string | null; // Google Fonts stylesheet for the fonts in use
};

export const TEMPLATE_DEFAULTS: Record<string, TemplateConfig> = {
  aurora: { bg: "#ffffff", ink: "#0b1020", accent: "#1463ff", soft: "#f2f6ff", font: "sans", hero: "split", radius: "lg" },
  midnight: { bg: "#07090f", ink: "#f4f6fb", accent: "#4d8dff", soft: "#111a2e", font: "display", hero: "full", radius: "md" },
  atelier: { bg: "#efebe4", ink: "#1b1712", accent: "#1b1712", soft: "#e4ded3", font: "serif", hero: "editorial", radius: "none" },
  verde: { bg: "#f3f8f6", ink: "#0f2a22", accent: "#11a27a", soft: "#e2f1ec", font: "sans", hero: "split", radius: "xl" },
  volt: { bg: "#05070d", ink: "#ffffff", accent: "#22d3ee", soft: "#0d1424", font: "display", hero: "full", radius: "sm" },
  bazaar: { bg: "#ffffff", ink: "#111827", accent: "#f59e0b", soft: "#fff7e6", font: "sans", hero: "banner", radius: "md", enquiry: "quote" },
  ledger: { bg: "#f6f7f9", ink: "#0f172a", accent: "#0f766e", soft: "#e7eef0", font: "sans", hero: "catalogue", radius: "sm", layout: "table", enquiry: "quote" },
  forge: { bg: "#0e0f11", ink: "#f2f2f0", accent: "#f97316", soft: "#1a1c20", font: "display", hero: "industrial", radius: "none", layout: "table", enquiry: "quote" },
  saffron: { bg: "#fbf6ee", ink: "#2a1a10", accent: "#c2410c", soft: "#f3e8d8", font: "serif", hero: "menu", radius: "lg", layout: "menu", enquiry: "table" },
  counsel: { bg: "#ffffff", ink: "#111827", accent: "#4f46e5", soft: "#eef0ff", font: "sans", hero: "services", radius: "xl", layout: "services", enquiry: "booking" },
  cloudline: { bg: "#060b18", ink: "#e8eefc", accent: "#38bdf8", soft: "#0d1630", font: "display", hero: "tech", radius: "md", layout: "plans", enquiry: "demo" },
  apothecary: { bg: "#f4fbfb", ink: "#0b2b2e", accent: "#0d9488", soft: "#dff3f1", font: "sans", hero: "pharmacy", radius: "lg", layout: "grid", enquiry: "prescription" },
  // ── Premium minimal collection (db/seeds/076_storefront_themes.sql) ──
  mono: {
    bg: "#fafaf8", ink: "#0a0a0a", accent: "#0a0a0a", soft: "#efefec", font: "sans", hero: "minimal", radius: "none",
    header: "minimal", productLayout: "grid", button: "underline", density: "airy", imageRatio: "portrait",
    headingFont: "Inter Tight", bodyFont: "Inter", storyStyle: "quote", testimonialStyle: "spotlight", faqStyle: "columns", contactStyle: "minimal",
  },
  editorial: {
    bg: "#f6f1e8", ink: "#1b1612", accent: "#8c3b2a", soft: "#ece4d6", font: "serif", hero: "cover", radius: "none",
    header: "centered", productLayout: "list", button: "outline", density: "cozy", imageRatio: "portrait",
    headingFont: "Playfair Display", bodyFont: "Source Serif 4", storyStyle: "quote", testimonialStyle: "spotlight", contactStyle: "split",
  },
  luxe: {
    bg: "#0b0b0c", ink: "#f4f1ea", accent: "#c8a96a", soft: "#161618", font: "serif", hero: "fullbleed", radius: "none",
    header: "centered", productLayout: "carousel", button: "outline", density: "airy", imageRatio: "tall", headingCase: "upper",
    headingFont: "Cormorant Garamond", bodyFont: "Montserrat", storyStyle: "split", testimonialStyle: "spotlight", contactStyle: "minimal",
  },
  swiss: {
    bg: "#ffffff", ink: "#111111", accent: "#e30613", soft: "#f2f2f2", font: "sans", hero: "swiss", radius: "none",
    header: "split", productLayout: "index", button: "solid", density: "compact", imageRatio: "square",
    headingFont: "Archivo", bodyFont: "Inter", storyStyle: "stats", testimonialStyle: "wall", faqStyle: "columns", contactStyle: "minimal",
  },
  pastel: {
    bg: "#fff6f2", ink: "#2d2433", accent: "#e8857a", soft: "#ffe4da", font: "serif", hero: "blob", radius: "xl",
    header: "classic", productLayout: "grid", button: "pill", density: "cozy", imageRatio: "square",
    headingFont: "Fraunces", bodyFont: "Nunito", storyStyle: "split", testimonialStyle: "cards", contactStyle: "cards",
  },
  brutal: {
    bg: "#f4f1ea", ink: "#000000", accent: "#ffde00", soft: "#ffffff", font: "display", hero: "brutal", radius: "none",
    header: "brutal", productLayout: "grid", button: "brutal", density: "compact", imageRatio: "square", headingCase: "upper",
    headingFont: "Archivo Black", bodyFont: "Space Mono", storyStyle: "stats", testimonialStyle: "wall", faqStyle: "columns", contactStyle: "split",
  },
  nordic: {
    bg: "#f5f5f0", ink: "#2b2e2a", accent: "#6b8f71", soft: "#e9e9e2", font: "sans", hero: "airy", radius: "md",
    header: "centered", productLayout: "masonry", button: "pill", density: "airy", imageRatio: "portrait",
    headingFont: "Manrope", bodyFont: "Manrope", storyStyle: "quote", testimonialStyle: "spotlight", contactStyle: "split",
  },
  gallery: {
    bg: "#ffffff", ink: "#111111", accent: "#111111", soft: "#f3f3f3", font: "display", hero: "gallery", radius: "none",
    header: "transparent", productLayout: "bleed", button: "underline", density: "compact", imageRatio: "portrait",
    headingFont: "Syne", bodyFont: "DM Sans", storyStyle: "split", testimonialStyle: "wall", contactStyle: "minimal",
  },
  kraft: {
    bg: "#f7f0e3", ink: "#3b2a1a", accent: "#b5542c", soft: "#efe3cc", font: "sans", hero: "blob", radius: "lg",
    header: "classic", productLayout: "masonry", button: "pill", density: "cozy", imageRatio: "portrait",
    headingFont: "Caveat", bodyFont: "Outfit", storyStyle: "split", testimonialStyle: "cards", contactStyle: "cards",
  },
  neon: {
    bg: "#07070d", ink: "#f2f2ff", accent: "#a855f7", soft: "#12121f", font: "display", hero: "minimal", radius: "lg",
    header: "minimal", productLayout: "carousel", button: "pill", density: "cozy", imageRatio: "square",
    headingFont: "Unbounded", bodyFont: "Sora", storyStyle: "stats", testimonialStyle: "wall", contactStyle: "split",
  },
};

/** Words the storefront uses for its products section, per kit layout. */
export const LAYOUT_COPY: Record<NonNullable<TemplateConfig["layout"]>, { nav: string; cta: string }> = {
  grid: { nav: "Shop", cta: "Shop the collection" },
  table: { nav: "Catalogue", cta: "Browse catalogue" },
  menu: { nav: "Menu", cta: "See the menu" },
  services: { nav: "Services", cta: "See services" },
  plans: { nav: "Plans", cta: "Compare plans" },
};

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

const RADIUS: Record<TemplateConfig["radius"], { card: string; pill: string }> = {
  none: { card: "rounded-none", pill: "rounded-none" },
  sm: { card: "rounded-md", pill: "rounded-md" },
  md: { card: "rounded-xl", pill: "rounded-full" },
  lg: { card: "rounded-2xl", pill: "rounded-full" },
  xl: { card: "rounded-[28px]", pill: "rounded-full" },
};

export function parseTemplateConfig(raw: string | null | undefined, slug: string): TemplateConfig {
  const base = TEMPLATE_DEFAULTS[slug] ?? TEMPLATE_DEFAULTS.aurora!;
  try {
    return { ...base, ...(raw ? (JSON.parse(raw) as Partial<TemplateConfig>) : {}) };
  } catch {
    return base;
  }
}

const CATEGORY = new Map(FONTS.map((f) => [f.family, f.category]));

function headingWeight(family: string | undefined, font: TemplateConfig["font"]): string {
  const cat = family ? CATEGORY.get(family) : font === "serif" ? "serif" : font === "display" ? "display" : "sans";
  if (cat === "serif") return "font-normal tracking-[-0.015em]";
  if (cat === "script") return "font-semibold tracking-normal";
  if (cat === "mono") return "font-bold tracking-[-0.02em]";
  if (cat === "display") return family ? "font-bold tracking-[-0.03em]" : "font-extrabold tracking-[-0.035em]";
  return "font-bold tracking-[-0.03em]";
}

export function buildTheme(slug: string, config: TemplateConfig, accentOverride?: string): StoreTheme {
  const accent = accentOverride && /^#[0-9a-f]{3,8}$/i.test(accentOverride) ? accentOverride : config.accent;
  const dark = luminance(config.bg) < 0.2;
  const onAccent = luminance(accent) > 0.45 ? "#0b0b0b" : "#ffffff";
  const r = RADIUS[config.radius] ?? RADIUS.lg;
  const { headingFont, bodyFont } = config;
  const fontClass = bodyFont ? "[font-family:var(--s-font-body)]" : config.font === "serif" ? "font-serif" : config.font === "display" ? "font-display" : "font-sans";
  const family = headingFont ? "[font-family:var(--s-font-heading)]" : config.font === "serif" ? "font-serif" : "font-display";
  const headingCase = config.headingCase ?? "normal";
  const vars: Record<string, string> = {
    "--s-bg": config.bg,
    "--s-ink": config.ink,
    "--s-accent": accent,
    "--s-on-accent": onAccent,
    "--s-soft": config.soft,
    "--s-line": dark ? "rgb(255 255 255 / 0.12)" : "rgb(0 0 0 / 0.09)",
    "--s-muted": dark ? "rgb(255 255 255 / 0.62)" : "rgb(0 0 0 / 0.58)",
  };
  if (headingFont) vars["--s-font-heading"] = fontStack(headingFont);
  if (bodyFont) vars["--s-font-body"] = fontStack(bodyFont);
  const button = config.button ?? (config.radius === "none" ? "solid" : "pill");
  const density = config.density ?? "cozy";
  const imageRatio = config.imageRatio ?? "square";
  return {
    ...config,
    accent,
    slug,
    dark,
    onAccent,
    fontClass,
    headingClass: `s-h ${family} ${headingWeight(headingFont, config.font)}`,
    card: r.card,
    pill: button === "brutal" || button === "solid" ? (config.radius === "none" ? "rounded-none" : r.pill) : r.pill,
    header: config.header ?? "classic",
    productLayout: config.productLayout ?? "grid",
    button,
    density,
    imageRatio,
    headingCase,
    fontHref: googleFontsHref([headingFont, bodyFont]),
    attrs: { "data-btn": button, "data-density": density, "data-ratio": imageRatio, "data-case": headingCase },
    vars,
  };
}

/** Template defaults ← website_templates.config ← legacy settings.accent ← the owner's tokens. */
export function themeFor(slug: string, rawConfig?: string | null, accentOverride?: string, tokens?: ThemeTokens): StoreTheme {
  const cfg: TemplateConfig = { ...parseTemplateConfig(rawConfig, slug), ...(tokens ?? {}) } as TemplateConfig;
  return buildTheme(slug, cfg, tokens?.accent ?? accentOverride);
}
