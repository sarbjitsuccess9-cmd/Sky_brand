import { z } from "zod";

// Client-safe: shared by the profile server actions and the profile / ID-card components.

export const LANGUAGES = [
  ["en", "English"],
  ["hi", "हिन्दी (Hindi)"],
  ["mr", "मराठी (Marathi)"],
  ["gu", "ગુજરાતી (Gujarati)"],
  ["bn", "বাংলা (Bengali)"],
  ["ta", "தமிழ் (Tamil)"],
  ["te", "తెలుగు (Telugu)"],
  ["kn", "ಕನ್ನಡ (Kannada)"],
  ["pa", "ਪੰਜਾਬੀ (Punjabi)"],
] as const;
export const THEMES = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["system", "Match my device"],
] as const;
export const TREE_VISIBILITY = [
  ["everyone", "Everyone in the network"],
  ["downline", "Only my downline"],
  ["sponsor", "Only me and my sponsor"],
  ["private", "Only me"],
] as const;

export const NOTIFY_KEYS = [
  ["email_orders", "Order & delivery updates", "Email"],
  ["email_payouts", "Wallet, payouts and withdrawals", "Email"],
  ["email_team", "New people joining your network", "Email"],
  ["email_news", "Sky Brand news and offers", "Email"],
  ["sms_alerts", "Important alerts by SMS", "SMS"],
  ["whatsapp_updates", "Updates on WhatsApp", "WhatsApp"],
] as const;
export type NotifyKey = (typeof NOTIFY_KEYS)[number][0];
export const NOTIFY_DEFAULTS: Record<NotifyKey, boolean> = {
  email_orders: true,
  email_payouts: true,
  email_team: true,
  email_news: false,
  sms_alerts: true,
  whatsapp_updates: false,
};

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const url = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/[^\s]+$/i.test(v), "Social links must start with https://");

export const aboutSchema = z.object({
  display_name: text(80),
  headline: text(120),
  bio: text(500),
  mobile: z.string().trim().regex(/^\+?\d{8,14}$/, "Enter a valid phone number"),
  dob: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v >= "1900-01-01" && v <= new Date().toISOString().slice(0, 10)), "Enter a valid date of birth"),
  // Blank = keep what is saved. Stored AES-GCM encrypted (src/features/funding/crypto.ts), shown masked.
  aadhaar: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/[\s-]/g, "") : null))
    .refine((v) => v === null || /^[2-9]\d{11}$/.test(v), "Aadhaar has 12 digits (4-4-4)"),
  pan: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null))
    .refine((v) => v === null || /^[A-Z]{5}\d{4}[A-Z]$/.test(v), "PAN looks like ABCDE1234F"),
  instagram: url,
  youtube: url,
  facebook: url,
  linkedin: url,
  x: url,
  website: url,
});

const phone = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.replace(/[\s-]/g, "") : null))
  .refine((v) => v === null || /^\+?\d{8,14}$/.test(v), "Enter a valid phone number");
export const contactSchema = z.object({
  whatsapp: phone,
  alt_mobile: phone,
  address_line1: text(200),
  address_line2: text(200),
  city: text(50),
  state: text(50),
  pincode: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{6}$/.test(v), "Pincode has 6 digits"),
});

const keep = (re: RegExp, msg: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || re.test(v), msg);
export const payoutSchema = z.object({
  upi_id: keep(/^[\w.\-]{2,}@[a-zA-Z]{2,}$/, "UPI looks like name@bank"),
  bank_account_holder_name: text(100),
  bank_name: text(100),
  bank_account_number: keep(/^\d{6,18}$/, "Account number has 6 to 18 digits"),
  bank_ifsc_code: keep(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, "IFSC looks like HDFC0001234").transform((v) => (v ? v.toUpperCase() : null)),
  bank_branch: text(100),
  nominee_name: text(100),
  nominee_relation: text(50),
});

export const privacySchema = z.object({
  show_photo: z.boolean(),
  show_name: z.boolean(),
  show_city: z.boolean(),
  show_phone: z.boolean(),
  tree_visibility: z.enum(["everyone", "downline", "sponsor", "private"]),
  profile_visibility: z.enum(["me", "followers", "everyone"]),
  tag_permission: z.enum(["group", "everyone"]),
  show_email: z.boolean(),
  allow_follow: z.boolean(),
});

export const prefsSchema = z.object({
  language: z.enum(LANGUAGES.map((l) => l[0]) as [string, ...string[]]),
  theme: z.enum(["dark", "light", "system"]),
  notify: z.object(Object.fromEntries(NOTIFY_KEYS.map((k) => [k[0], z.boolean()])) as Record<NotifyKey, z.ZodBoolean>),
});

export const passwordSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email"),
    password: z.string().min(8, "Use at least 8 characters").max(100),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords don't match", path: ["confirm"] });

export const emailRequestSchema = z.object({ email: z.email("Enter a valid email").max(100) });
export const emailConfirmSchema = z.object({ email: z.email().max(100), code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });

/* ID card design (stored as JSON in mlm_member_profiles.card_design) */
export const CARD_TEMPLATES = [
  ["profile", "Profile"],
  ["aurora", "Aurora"],
  ["carbon", "Carbon"],
  ["clean", "Clean"],
  ["pulse", "Pulse"],
  ["wave", "Wave"],
] as const;
export const CARD_FONTS = [
  ["modern", "Modern sans", `"Helvetica Neue", Helvetica, Arial, sans-serif`],
  ["classic", "Classic serif", `Georgia, "Times New Roman", serif`],
  ["mono", "Technical mono", `ui-monospace, "SF Mono", Menlo, Consolas, monospace`],
  ["rounded", "Friendly rounded", `"Trebuchet MS", "Segoe UI", Verdana, sans-serif`],
  ["elegant", "Elegant", `Palatino, "Palatino Linotype", "Book Antiqua", serif`],
] as const;
export const CARD_SHOW = ["photo", "memberId", "rank", "joined", "sponsor", "state", "qr", "tagline", "dob", "phone", "email", "signature"] as const;
export type CardShowKey = (typeof CARD_SHOW)[number];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const cardDesignSchema = z.object({
  template: z.enum(CARD_TEMPLATES.map((t) => t[0]) as [string, ...string[]]),
  c1: hex,
  c2: hex,
  font: z.enum(CARD_FONTS.map((f) => f[0]) as [string, ...string[]]),
  tagline: z.string().trim().max(60),
  show: z.object(Object.fromEntries(CARD_SHOW.map((k) => [k, z.boolean().default(true)])) as Record<CardShowKey, z.ZodDefault<z.ZodBoolean>>),
});
export type CardDesign = z.infer<typeof cardDesignSchema>;
export const DEFAULT_CARD: CardDesign = {
  template: "profile",
  c1: "#1463FF",
  c2: "#22D3EE",
  font: "modern",
  tagline: "One world. Many possibilities.",
  show: { photo: true, memberId: true, rank: true, joined: true, sponsor: true, state: true, qr: true, tagline: true, dob: true, phone: true, email: true, signature: true },
};
export const CARD_PRESETS: [string, string, string][] = [
  ["Sky", "#1463FF", "#22D3EE"],
  ["Sunset", "#F97316", "#EC4899"],
  ["Violet", "#7C3AED", "#38BDF8"],
  ["Emerald", "#059669", "#A3E635"],
  ["Royal", "#1E3A8A", "#C084FC"],
  ["Gold", "#B45309", "#FCD34D"],
  ["Rose", "#BE123C", "#FB7185"],
  ["Slate", "#0F172A", "#64748B"],
];

export const VISIBILITY = [
  ["me", "Only me"],
  ["followers", "My followers"],
  ["everyone", "Everyone"],
] as const;
export const TAGGING = [
  ["group", "Group members"],
  ["everyone", "Everyone"],
] as const;

export const requestSchema = z.object({
  kind: z.enum(["transfer", "delete"]),
  note: z.string().trim().max(600).optional().transform((v) => v || null),
  new_owner_email: z.string().trim().toLowerCase().optional().transform((v) => v || null),
}).refine((v) => v.kind !== "transfer" || (v.new_owner_email !== null && z.email().safeParse(v.new_owner_email).success), { message: "Enter the email of the person who should take over", path: ["new_owner_email"] });
