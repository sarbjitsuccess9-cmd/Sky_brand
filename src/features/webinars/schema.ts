import { z } from "zod";
import { slugify } from "@/lib/format";
import { COUNTRIES, KINDS, MODES, TIMEZONES, TOPIC_KEYS, countryName, type AgendaItem, type FaqItem, type Speaker } from "./types";
import { zonedInputToUtc } from "./time";

// Validation shared by the staff editor and the "host a webinar" proposal form. No "use server" here (plain helpers).
const url = z
  .string()
  .trim()
  .max(400)
  .refine((v) => !v || /^https?:\/\//i.test(v) || v.startsWith("/"), "Use a full link starting with https://")
  .optional()
  .default("");
const flag = z
  .union([z.literal("1"), z.literal("0"), z.literal("on"), z.literal("")])
  .optional()
  .transform((v) => (v === "1" || v === "on" ? 1 : 0));
const text = (max: number) => z.string().trim().max(max).optional().default("");

export const webinarSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  title: z.string().trim().min(5, "Give it a title of at least 5 characters.").max(200),
  subtitle: text(255),
  summary: text(500),
  description: text(8000),
  kind: z.enum(KINDS.map((k) => k.key) as [string, ...string[]]),
  topic: z.string().refine((v) => TOPIC_KEYS.includes(v), "Choose a topic."),
  language: z.string().trim().min(2, "Choose a language.").max(40),
  mode: z.enum(MODES.map((m) => m.key) as [string, ...string[]]),
  country_code: z.string().refine((v) => COUNTRIES.some((c) => c[0] === v), "Choose a country."),
  state: text(80),
  city: text(80),
  venue: text(200),
  address: text(300),
  map_url: url,
  timezone: z.string().refine((v) => TIMEZONES.some((t) => t[0] === v), "Choose the event's time zone."),
  starts_local: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Pick the start date and time."),
  duration_min: z.coerce.number().int().min(15, "At least 15 minutes.").max(1440, "At most 24 hours."),
  price: z.coerce.number().min(0, "Price can't be negative.").max(500000),
  capacity: z.coerce.number().int().min(0).max(100000),
  waitlist_enabled: flag,
  join_url: url,
  cover: url,
  audience: text(255),
  certificate: flag,
  speakers_text: text(2000),
  agenda_text: text(4000),
  outcomes_text: text(2000),
  faq_text: text(4000),
});

export type WebinarInput = z.infer<typeof webinarSchema>;

/** Rules that need two fields at once. Returns an error message or null. */
export function crossCheck(d: WebinarInput): string | null {
  if (d.mode !== "online" && !d.city) return "Add the city where it takes place.";
  if (d.mode !== "online" && !d.venue) return "Add the venue name.";
  return null;
}

export const staffSchema = webinarSchema.extend({
  host_type: z.enum(["staff", "expert", "entrepreneur", "partner"]),
  host_name: z.string().trim().min(2, "Who is hosting?").max(120),
  host_title: text(160),
  host_photo: url,
  host_ref_id: z.coerce.number().int().min(0).optional().default(0),
  replay_url: url,
  slides_url: url,
  transcript: text(60000),
  is_featured: flag,
  is_promoted: flag,
  promo_weight: z.coerce.number().int().min(0).max(1000).optional().default(0),
  status: z.enum(["draft", "pending", "published", "cancelled", "rejected"]),
  review_note: text(400),
});

const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const cut = (l: string) => l.split("|").map((p) => p.trim());

export function parseAgenda(s: string): AgendaItem[] {
  return lines(s).slice(0, 30).map((l) => {
    const p = cut(l);
    if (p.length === 1) return { title: p[0]! };
    if (p.length === 2) return { time: p[0], title: p[1]! };
    return { time: p[0], title: p[1]!, detail: p.slice(2).join(" | ") };
  }).filter((a) => a.title);
}
export const parseSpeakers = (s: string): Speaker[] =>
  lines(s).slice(0, 12).map((l) => {
    const p = cut(l);
    return { name: p[0]!, title: p[1] || undefined, photo: p[2] || undefined };
  }).filter((a) => a.name);
export const parseOutcomes = (s: string): string[] => lines(s).slice(0, 12);
export const parseFaq = (s: string): FaqItem[] =>
  lines(s).slice(0, 15).map((l) => {
    const p = cut(l);
    return { q: p[0]!, a: p.slice(1).join(" | ") };
  }).filter((f) => f.q && f.a);

export const agendaText = (a: AgendaItem[]) => a.map((x) => [x.time, x.title, x.detail].filter((v) => v !== undefined).join(" | ")).join("\n");
export const speakersText = (a: Speaker[]) => a.map((x) => [x.name, x.title ?? "", x.photo ?? ""].join(" | ").replace(/( \| )+$/, "")).join("\n");
export const faqText = (a: FaqItem[]) => a.map((x) => `${x.q} | ${x.a}`).join("\n");

/** Everything the INSERT/UPDATE needs from a validated form, with UTC times and JSON columns. */
export function toRow(d: WebinarInput) {
  const starts = zonedInputToUtc(d.starts_local, d.timezone);
  if (!starts) return null;
  const ends = new Date(new Date(`${starts.replace(" ", "T")}Z`).getTime() + d.duration_min * 60000).toISOString().slice(0, 19).replace("T", " ");
  return {
    starts,
    ends,
    country: countryName(d.country_code),
    state: d.state || null,
    city: d.city || null,
    speakers: JSON.stringify(parseSpeakers(d.speakers_text)),
    agenda: JSON.stringify(parseAgenda(d.agenda_text)),
    outcomes: JSON.stringify(parseOutcomes(d.outcomes_text)),
    faq: JSON.stringify(parseFaq(d.faq_text)),
  };
}

export const makeSlug = (title: string) => slugify(title) || "webinar";

export const registerSchema = z.object({
  webinar_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Tell us your name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(150),
  phone: z.string().trim().max(20).optional().default("").refine((v) => !v || /^\+?[0-9 ()-]{7,18}$/.test(v), "Enter a phone number with 7–15 digits."),
  guests: z.coerce.number().int().min(0).max(3).optional().default(0),
});
