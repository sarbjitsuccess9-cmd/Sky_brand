// Shape of user_websites.settings (JSON). Written by the wizard, edited in Engine → Storefront,
// rendered by /store/[slug]. Keep this file the single source of truth for that JSON.

export type SectionType =
  | "hero"
  | "products"
  | "categories"
  | "story"
  | "gallery"
  | "testimonials"
  | "banner"
  | "faq"
  | "contact"
  | "newsletter"
  | "offers"; // routes / rooms / services / events (src/features/models). Injected at render time, never saved.

export type StorefrontSection = {
  id: string; // stable id for drag & drop
  type: SectionType;
  title?: string;
  enabled: boolean;
};

export type StorefrontSettings = {
  template: string; // website_templates.slug
  tagline: string; // small italic line above the headline
  headline: string;
  intro: string;
  heroImage: string;
  accent?: string; // overrides the template accent colour
  announcement?: string; // thin bar above the header
  sections: StorefrontSection[];
  contact: { phone?: string; email?: string; whatsapp?: string; address?: string; instagram?: string };
};

export const DEFAULT_SECTIONS: StorefrontSection[] = [
  { id: "hero", type: "hero", enabled: true },
  { id: "products", type: "products", title: "Bestsellers", enabled: true },
  { id: "banner", type: "banner", enabled: true },
  { id: "story", type: "story", title: "Our story", enabled: true },
  { id: "gallery", type: "gallery", title: "In the wild", enabled: true },
  { id: "testimonials", type: "testimonials", title: "Loved by customers", enabled: true },
  { id: "faq", type: "faq", title: "Questions", enabled: true },
  { id: "contact", type: "contact", title: "Visit or call us", enabled: true },
  { id: "newsletter", type: "newsletter", enabled: false },
];

export function parseSettings(raw: string | null | undefined, fallback: Partial<StorefrontSettings> = {}): StorefrontSettings {
  let data: Partial<StorefrontSettings> = {};
  try {
    data = raw ? (JSON.parse(raw) as Partial<StorefrontSettings>) : {};
  } catch {
    data = {};
  }
  return {
    template: data.template ?? fallback.template ?? "aurora",
    tagline: data.tagline ?? fallback.tagline ?? "",
    headline: data.headline ?? fallback.headline ?? "",
    intro: data.intro ?? fallback.intro ?? "",
    heroImage: data.heroImage ?? fallback.heroImage ?? "/media/hero/hero-shopping.jpg",
    accent: data.accent ?? fallback.accent,
    announcement: data.announcement ?? fallback.announcement,
    sections: Array.isArray(data.sections) && data.sections.length ? data.sections : DEFAULT_SECTIONS,
    contact: { ...(fallback.contact ?? {}), ...(data.contact ?? {}) },
  };
}
