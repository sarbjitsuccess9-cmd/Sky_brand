// Shared (client + server) shapes, labels and pure helpers for Webinars. Docs: docs/modules/webinars.md
export const MODES = [
  { key: "online", label: "Online" },
  { key: "offline", label: "In person" },
  { key: "hybrid", label: "Hybrid" },
] as const;
export type WebinarMode = (typeof MODES)[number]["key"];
export const modeLabel = (k: string) => MODES.find((m) => m.key === k)?.label ?? k;

export const KINDS = [
  { key: "webinar", label: "Webinar" },
  { key: "workshop", label: "Workshop" },
  { key: "masterclass", label: "Masterclass" },
  { key: "summit", label: "Summit" },
  { key: "meetup", label: "Meetup" },
  { key: "expo", label: "Expo" },
] as const;
export type WebinarKind = (typeof KINDS)[number]["key"];
export const kindLabel = (k: string) => KINDS.find((m) => m.key === k)?.label ?? k;

export const TOPICS = [
  { key: "start", label: "Starting a business" },
  { key: "ecommerce", label: "E-commerce & D2C" },
  { key: "marketing", label: "Marketing & social" },
  { key: "finance", label: "GST, tax & finance" },
  { key: "funding", label: "Funding & loans" },
  { key: "export", label: "Export & global trade" },
  { key: "tech", label: "Tech & AI" },
  { key: "network", label: "Network marketing" },
] as const;
export const TOPIC_KEYS = TOPICS.map((t) => t.key) as string[];
export const topicLabel = (k: string) => TOPICS.find((m) => m.key === k)?.label ?? k;

export const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi", "Gujarati", "Bengali", "Punjabi", "Odia", "Arabic"] as const;

export const TIMEZONES = [
  ["Asia/Kolkata", "India (IST)"],
  ["Asia/Dubai", "Dubai (GST)"],
  ["Asia/Kathmandu", "Kathmandu (NPT)"],
  ["Asia/Dhaka", "Dhaka (BST)"],
  ["Asia/Singapore", "Singapore (SGT)"],
  ["Australia/Sydney", "Sydney (AEST)"],
  ["Europe/London", "London (GMT/BST)"],
  ["Europe/Berlin", "Berlin (CET)"],
  ["America/New_York", "New York (ET)"],
  ["America/Chicago", "Chicago (CT)"],
  ["America/Los_Angeles", "Los Angeles (PT)"],
] as const;

export const STATUSES = ["draft", "pending", "published", "cancelled", "rejected"] as const;
export type WebinarStatus = (typeof STATUSES)[number];

export type AgendaItem = { time?: string; title: string; detail?: string };
export type Speaker = { name: string; title?: string; photo?: string };
export type FaqItem = { q: string; a: string };

/** A webinar as listed in cards, the explorer and the strip (JSON columns are not loaded). */
export type WebinarCardData = {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  summary: string | null;
  kind: WebinarKind;
  topic: string;
  language: string;
  mode: WebinarMode;
  country_code: string;
  country: string;
  state: string | null;
  city: string | null;
  venue: string | null;
  timezone: string;
  starts_at: string; // UTC "YYYY-MM-DD HH:MM:SS"
  ends_at: string; // UTC
  price: number;
  capacity: number;
  seats_taken: number;
  cover: string | null;
  host_name: string;
  host_title: string | null;
  host_photo: string | null;
  host_type: string;
  is_featured: number;
  is_promoted: number;
  promo_weight: number;
  has_replay: number;
};

export type WebinarFull = WebinarCardData & {
  description: string | null;
  address: string | null;
  map_url: string | null;
  join_url: string | null;
  waitlist_enabled: number;
  speakers: Speaker[];
  agenda: AgendaItem[];
  outcomes: string[];
  faq: FaqItem[];
  audience: string | null;
  certificate: number;
  replay_url: string | null;
  slides_url: string | null;
  transcript: string | null;
  status: WebinarStatus;
  review_note: string | null;
  proposed_by_role: string | null;
  proposed_by_id: number | null;
  host_ref_id: number | null;
  rating_avg: number | null;
  rating_count: number;
};

export type WebinarActionResult = { ok: boolean; message: string; ts: number; id?: number; token?: string; status?: string; redirect?: string } | undefined;

/* ── pure helpers (safe on the client) ─────────────────────────────────────────────────── */
/** DB datetimes are UTC strings; make them a real Date. */
export const utc = (s: string) => new Date(`${s.replace(" ", "T")}Z`);
export const seatsLeft = (w: Pick<WebinarCardData, "capacity" | "seats_taken">) => (w.capacity > 0 ? Math.max(0, w.capacity - w.seats_taken) : null);
export const isFull = (w: Pick<WebinarCardData, "capacity" | "seats_taken">) => w.capacity > 0 && w.seats_taken >= w.capacity;
export const hasEnded = (w: Pick<WebinarCardData, "ends_at">, now = Date.now()) => utc(w.ends_at).getTime() < now;
export const isLive = (w: Pick<WebinarCardData, "starts_at" | "ends_at">, now = Date.now()) => utc(w.starts_at).getTime() <= now && utc(w.ends_at).getTime() >= now;
export const placeLine = (w: Pick<WebinarCardData, "mode" | "city" | "state" | "country" | "country_code">) => {
  if (w.mode === "online") return w.city ? `Online · ${w.city} time` : "Online";
  const parts = [w.city, w.country_code === "IN" ? w.state : w.country].filter(Boolean);
  return `${w.mode === "hybrid" ? "Hybrid · " : ""}${parts.join(", ")}`;
};

export const COUNTRY_FLAG: Record<string, string> = { IN: "🇮🇳", AE: "🇦🇪", SG: "🇸🇬", GB: "🇬🇧", US: "🇺🇸", NP: "🇳🇵", BD: "🇧🇩", DE: "🇩🇪", AU: "🇦🇺", CA: "🇨🇦" };

export const COUNTRIES = [
  ["IN", "India"], ["AE", "United Arab Emirates"], ["SG", "Singapore"], ["GB", "United Kingdom"], ["US", "United States"], ["NP", "Nepal"],
  ["BD", "Bangladesh"], ["LK", "Sri Lanka"], ["SA", "Saudi Arabia"], ["QA", "Qatar"], ["DE", "Germany"], ["AU", "Australia"], ["CA", "Canada"], ["MY", "Malaysia"],
] as const;
export const countryName = (code: string) => COUNTRIES.find((c) => c[0] === code)?.[1] ?? code;

export const INDIA_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "Delhi", "Jammu and Kashmir", "Ladakh", "Chandigarh", "Puducherry",
] as const;
