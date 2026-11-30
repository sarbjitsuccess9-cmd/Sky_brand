// Turns website_templates.config into the look used by /store/[slug] and the wizard preview.
// Safe on server and client.

export type TemplateConfig = {
  bg: string;
  ink: string;
  accent: string;
  soft: string;
  font: "sans" | "display" | "serif";
  hero: "split" | "full" | "editorial" | "banner";
  radius: "none" | "sm" | "md" | "lg" | "xl";
};

export type StoreTheme = TemplateConfig & {
  slug: string;
  dark: boolean;
  onAccent: string; // text colour that reads on the accent
  vars: Record<string, string>;
  fontClass: string;
  headingClass: string;
  card: string; // rounded class for cards
  pill: string; // rounded class for buttons
};

export const TEMPLATE_DEFAULTS: Record<string, TemplateConfig> = {
  aurora: { bg: "#ffffff", ink: "#0b1020", accent: "#1463ff", soft: "#f2f6ff", font: "sans", hero: "split", radius: "lg" },
  midnight: { bg: "#07090f", ink: "#f4f6fb", accent: "#4d8dff", soft: "#111a2e", font: "display", hero: "full", radius: "md" },
  atelier: { bg: "#efebe4", ink: "#1b1712", accent: "#1b1712", soft: "#e4ded3", font: "serif", hero: "editorial", radius: "none" },
  verde: { bg: "#f3f8f6", ink: "#0f2a22", accent: "#11a27a", soft: "#e2f1ec", font: "sans", hero: "split", radius: "xl" },
  volt: { bg: "#05070d", ink: "#ffffff", accent: "#22d3ee", soft: "#0d1424", font: "display", hero: "full", radius: "sm" },
  bazaar: { bg: "#ffffff", ink: "#111827", accent: "#f59e0b", soft: "#fff7e6", font: "sans", hero: "banner", radius: "md" },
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

export function buildTheme(slug: string, config: TemplateConfig, accentOverride?: string): StoreTheme {
  const accent = accentOverride && /^#[0-9a-f]{3,8}$/i.test(accentOverride) ? accentOverride : config.accent;
  const dark = luminance(config.bg) < 0.2;
  const onAccent = luminance(accent) > 0.45 ? "#0b0b0b" : "#ffffff";
  const r = RADIUS[config.radius] ?? RADIUS.lg;
  const fontClass = config.font === "serif" ? "font-serif" : config.font === "display" ? "font-display" : "font-sans";
  const headingClass =
    config.font === "serif"
      ? "font-serif font-normal tracking-[-0.02em]"
      : config.font === "display"
        ? "font-display font-extrabold tracking-[-0.035em]"
        : "font-display font-bold tracking-[-0.03em]";
  return {
    ...config,
    accent,
    slug,
    dark,
    onAccent,
    fontClass,
    headingClass,
    card: r.card,
    pill: r.pill,
    vars: {
      "--s-bg": config.bg,
      "--s-ink": config.ink,
      "--s-accent": accent,
      "--s-on-accent": onAccent,
      "--s-soft": config.soft,
      "--s-line": dark ? "rgb(255 255 255 / 0.12)" : "rgb(0 0 0 / 0.09)",
      "--s-muted": dark ? "rgb(255 255 255 / 0.62)" : "rgb(0 0 0 / 0.58)",
    },
  };
}

export function themeFor(slug: string, rawConfig?: string | null, accentOverride?: string): StoreTheme {
  return buildTheme(slug, parseTemplateConfig(rawConfig, slug), accentOverride);
}
