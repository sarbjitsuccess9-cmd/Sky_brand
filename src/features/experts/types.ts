// Shared (client + server) shapes and labels for the Experts feature.

export const EXPERT_TYPES = [
  { key: "business_coach", label: "Business coaches", short: "Business coach", blurb: "Turn the idea into a plan — and stick to it." },
  { key: "compliance", label: "Documentation & compliance", short: "Documentation guide", blurb: "MSME, FSSAI, shop act, IEC — filed right the first time." },
  { key: "ca_tax", label: "CA · GST & tax", short: "Chartered Accountant", blurb: "GST, returns, books and company setup." },
  { key: "legal", label: "Legal & trademark", short: "Lawyer", blurb: "Protect the name, sign safe contracts." },
  { key: "marketing", label: "Marketing & growth", short: "Growth marketer", blurb: "Ads, Instagram, launches and listings." },
  { key: "funding", label: "Funding & investors", short: "Funding advisor", blurb: "Loans, subsidies, pitch decks and investors." },
  { key: "tech", label: "Websites, apps & servers", short: "Tech expert", blurb: "Domains, stores, apps, hosting and servers." },
  { key: "export", label: "Import & export", short: "Trade expert", blurb: "Buyers abroad, customs and shipping." },
  { key: "hr", label: "HR & payroll", short: "HR advisor", blurb: "Hiring, salaries, PF/ESI and policies." },
] as const;

export type ExpertType = (typeof EXPERT_TYPES)[number]["key"];
export const EXPERT_TYPE_KEYS = EXPERT_TYPES.map((t) => t.key) as ExpertType[];
export const typeLabel = (k: string) => EXPERT_TYPES.find((t) => t.key === k)?.short ?? "Expert";

export const PLATFORMS = [
  { key: "zoom", label: "Zoom meeting", short: "Zoom" },
  { key: "in_person", label: "Face to face", short: "In person" },
  { key: "call", label: "Phone call", short: "Call" },
  { key: "chat", label: "Chat session", short: "Chat" },
] as const;

export type Platform = (typeof PLATFORMS)[number]["key"];
export const PLATFORM_KEYS = PLATFORMS.map((p) => p.key) as Platform[];
export const platformLabel = (k: string) => PLATFORMS.find((p) => p.key === k)?.label ?? k;

export const BOOKING_STATUSES = ["requested", "confirmed", "done", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Public profile — safe to send to anyone (no prices, no platforms). */
export type Expert = {
  id: number;
  slug: string;
  name: string;
  photo: string | null;
  title: string;
  type: ExpertType;
  bio: string | null;
  provides: string[];
  languages: string | null;
  city: string | null;
  years_experience: number;
  rating: number;
  sessions_done: number;
  free_first_session: boolean;
};

/** Where/what an hour costs — only ever loaded for signed-in users. */
export type ExpertPlatform = { platform: Platform; price_per_hour: number; details: string | null };

export type FreeSessionStatus = { eligible: boolean; daysLeft: number; windowDays: number; reason?: "used" | "expired" | "staff" };

export type Booking = {
  id: number;
  consultant_id: number;
  slug: string;
  name: string;
  photo: string | null;
  title: string;
  platform: Platform;
  scheduled_at: string;
  duration_min: number;
  topic: string;
  notes: string | null;
  price_quoted: number;
  is_free: number;
  status: BookingStatus;
  staff_note: string | null;
  created_at: string;
  paid_at: string | null; // set when paid online (sky_payments, purpose expert_session)
};

/** Same shape as the admin panel's ActionResult so admin forms (ActionForm) can use these actions. */
export type ExpertActionResult = { ok: boolean; message: string; ts: number } | undefined;
