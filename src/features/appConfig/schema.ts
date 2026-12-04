// App configuration stored in sky_app_config (key → JSON). Pure module: shared by server, admin editor and API.
// Add a setting: add a schema + default + CONFIG entry here (and a seed row if you want a starting value).
import { z } from "zod";

export const FLAG_KEYS = ["leadgen", "mlm_shop", "supply", "live_chat", "funding", "mlm_builder", "upcoming_sales", "gateways"] as const;
export type FlagKey = (typeof FLAG_KEYS)[number];
export const FLAG_LABELS: Record<FlagKey, string> = {
  leadgen: "Lead generator",
  mlm_shop: "MLM shop (kits & combos)",
  supply: "Supply network & pipelines",
  live_chat: "Live chat & call-back",
  funding: "Funding & loan applications",
  mlm_builder: "MLM plan builder",
  upcoming_sales: "Upcoming sales",
  gateways: "Payment gateways",
};

export const TAB_ICONS = ["Home", "Grid3X3", "Sparkles", "ShoppingBag", "User", "Heart", "Search", "Store", "Package", "Rocket", "GraduationCap", "MessageCircle", "Phone", "Users", "Tag", "Flame"] as const;

const link = z.string().trim().max(300).refine((v) => v === "" || v.startsWith("/") || /^https?:\/\//i.test(v), "Use a path like /shop or a full https:// link");
const version = z.string().trim().regex(/^\d+(\.\d+){0,2}$/, "Use a version like 1.2.0");

export const announcementSchema = z.object({ on: z.boolean(), text: z.string().trim().max(200), link, tone: z.enum(["brand", "sale", "dark"]).default("brand") });
export const maintenanceSchema = z.object({ site: z.boolean(), app: z.boolean(), message: z.string().trim().max(300), until: z.string().trim().max(40).default("") });
export const appSchema = z.object({ min_version: version, latest_version: version, android_url: link, ios_url: link, force_update_message: z.string().trim().max(200) });
export const flagsSchema = z.record(z.string(), z.boolean());
export const supportSchema = z.object({
  phone: z.string().trim().max(30),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  whatsapp: z.string().trim().max(30),
  hours: z.string().trim().max(60),
});
export const tabbarSchema = z
  .array(z.object({ href: link.refine((v) => v !== "", "Every tab needs a link"), label: z.string().trim().min(1).max(14), icon: z.enum(TAB_ICONS), center: z.boolean().optional() }))
  .min(3, "Keep 3 to 5 tabs")
  .max(5, "Keep 3 to 5 tabs");
export const heroSlidesSchema = z.array(z.object({ image: link.refine((v) => v !== "", "Every slide needs an image"), title: z.string().trim().max(120), subtitle: z.string().trim().max(200).optional(), href: link, cta: z.string().trim().max(30).optional() })).max(10);

export type Announcement = z.infer<typeof announcementSchema>;
export type Maintenance = z.infer<typeof maintenanceSchema>;
export type AppInfo = z.infer<typeof appSchema>;
export type Support = z.infer<typeof supportSchema>;
export type TabItem = z.infer<typeof tabbarSchema>[number];
export type HeroSlide = z.infer<typeof heroSlidesSchema>[number];

export type AppConfig = {
  announcement: Announcement;
  maintenance: Maintenance;
  app: AppInfo;
  flags: Record<FlagKey, boolean>;
  support: Support;
  tabbar: TabItem[];
  hero_slides: HeroSlide[];
};

export const DEFAULTS: AppConfig = {
  announcement: { on: false, text: "", link: "", tone: "brand" },
  maintenance: { site: false, app: false, message: "We are making Sky Brand better. Back in a few minutes.", until: "" },
  app: { min_version: "1.0.0", latest_version: "1.0.0", android_url: "", ios_url: "", force_update_message: "Please update the Sky Brand app to continue." },
  flags: Object.fromEntries(FLAG_KEYS.map((k) => [k, true])) as Record<FlagKey, boolean>,
  support: { phone: "", email: "", whatsapp: "", hours: "24×7" },
  tabbar: [
    { href: "/", label: "Home", icon: "Home" },
    { href: "/shop", label: "Shop", icon: "Grid3X3" },
    { href: "/you", label: "YOU", icon: "Sparkles", center: true },
    { href: "/cart", label: "Cart", icon: "ShoppingBag" },
    { href: "/account", label: "Account", icon: "User" },
  ],
  hero_slides: [],
};

export type FieldSpec = { name: string; label: string; type: "toggle" | "text" | "textarea" | "select"; options?: string[]; hint?: string };
export type ConfigKey = keyof AppConfig;

/** Editor metadata. `fields` = typed form; no `fields` = raw JSON only. */
export const CONFIG: Record<ConfigKey, { label: string; description: string; schema: z.ZodType; fields?: FieldSpec[] }> = {
  announcement: {
    label: "Announcement bar",
    description: "A slim bar at the very top of every page.",
    schema: announcementSchema,
    fields: [
      { name: "on", label: "Show the bar", type: "toggle" },
      { name: "text", label: "Message", type: "text" },
      { name: "link", label: "Link (path or https://…)", type: "text" },
      { name: "tone", label: "Colour", type: "select", options: ["brand", "sale", "dark"] },
    ],
  },
  maintenance: {
    label: "Maintenance mode",
    description: "Visitors see a maintenance screen. Signed-in staff can still use the site.",
    schema: maintenanceSchema,
    fields: [
      { name: "site", label: "Website in maintenance", type: "toggle" },
      { name: "app", label: "Mobile app in maintenance", type: "toggle" },
      { name: "message", label: "Message", type: "textarea" },
      { name: "until", label: "Back by (free text, optional)", type: "text", hint: "e.g. 6 PM today" },
    ],
  },
  app: {
    label: "Mobile app",
    description: "Versions and store links the Capacitor app checks on start (GET /api/app-config).",
    schema: appSchema,
    fields: [
      { name: "min_version", label: "Minimum supported version", type: "text", hint: "Older apps are asked to update" },
      { name: "latest_version", label: "Latest version", type: "text" },
      { name: "android_url", label: "Play Store link", type: "text" },
      { name: "ios_url", label: "App Store link", type: "text" },
      { name: "force_update_message", label: "Update message", type: "text" },
    ],
  },
  flags: {
    label: "Feature switches",
    description: "Turn whole sections on or off without a deploy. Pages check these with isFeatureOn().",
    schema: flagsSchema,
    fields: FLAG_KEYS.map((k) => ({ name: k, label: FLAG_LABELS[k], type: "toggle" as const })),
  },
  support: {
    label: "Support contacts",
    description: "Shown in the header, support page and app.",
    schema: supportSchema,
    fields: [
      { name: "phone", label: "Phone", type: "text" },
      { name: "email", label: "Email", type: "text" },
      { name: "whatsapp", label: "WhatsApp number", type: "text" },
      { name: "hours", label: "Hours", type: "text" },
    ],
  },
  tabbar: { label: "Phone tab bar", description: "3–5 tabs. Icons: " + TAB_ICONS.join(", ") + ". Set center: true on one tab for the raised button.", schema: tabbarSchema },
  hero_slides: { label: "Home hero slides", description: "Empty = the built-in slides. Each: image, title, subtitle?, href, cta?.", schema: heroSlidesSchema },
};
export const CONFIG_KEYS = Object.keys(CONFIG) as ConfigKey[];
