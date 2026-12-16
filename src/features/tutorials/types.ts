// Client-safe tutorial model (no server-only here — the help drawer, tour runner and admin previews import it in the browser).
import type { CharacterMood, CharacterPose } from "@/components/ui/characters";

/** Languages the editor offers. English is the plain column; the rest live in the `i18n` JSON. Add a code here to add a language. */
export const LANGS = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
] as const;
export type LangCode = (typeof LANGS)[number]["code"];
export const EXTRA_LANGS = LANGS.filter((l) => l.code !== "en");

/** The panels a tutorial can belong to. `roles` = the session roles that live there. */
export const PANELS = [
  { key: "engine", label: "Business Engine", prefix: "/engine", roles: ["entrepreneur"] },
  { key: "seller", label: "Seller Hub", prefix: "/seller", roles: ["vendor", "retailer"] },
  { key: "network", label: "Network", prefix: "/network", roles: ["network"] },
  { key: "franchise", label: "Franchise", prefix: "/franchise", roles: ["franchise"] },
  { key: "pro", label: "Partner desk", prefix: "/pro", roles: ["pro"] },
  { key: "admin", label: "Admin", prefix: "/admin", roles: ["admin"] },
  { key: "account", label: "Shop account", prefix: "/account", roles: ["customer"] },
  { key: "site", label: "Public site", prefix: "/", roles: [] },
] as const;
export type PanelKey = (typeof PANELS)[number]["key"];
export const PANEL_LABEL: Record<string, string> = Object.fromEntries(PANELS.map((p) => [p.key, p.label]));
export const AUDIENCE_ROLES = ["entrepreneur", "vendor", "retailer", "network", "franchise", "pro", "admin", "customer"] as const;

const NO_HELP = ["/admin/login", "/admin/invite", "/admin/signed-out", "/admin/forbidden"];
/** Which panel a URL path belongs to (null = the help button is not shown there). */
export function panelOfPath(path: string): PanelKey | null {
  const p = path.split("?")[0]!.replace(/\/+$/, "") || "/";
  if (NO_HELP.some((n) => p === n || p.startsWith(`${n}/`))) return null;
  for (const panel of PANELS) if (panel.key !== "site" && (p === panel.prefix || p.startsWith(`${panel.prefix}/`))) return panel.key;
  if (p === "/help" || p.startsWith("/help/")) return "site";
  return null;
}

/**
 * Does a tutorial's `route` cover this path? 0 = no. Higher = more specific, so "/engine/pdf" beats "/engine/*" beats "" (whole panel).
 *   "/engine/pdf"       that exact page only
 *   "/engine/billing/*" that page and everything below it
 *   ""                  anywhere in the panel
 */
export function routeScore(route: string, path: string): number {
  const p = path.split("?")[0]!.replace(/\/+$/, "") || "/";
  const r = (route || "").trim();
  if (!r) return 1;
  if (r.endsWith("/*")) {
    const base = r.slice(0, -2) || "/";
    return p === base || p.startsWith(`${base}/`) ? 10 + base.length : 0;
  }
  const exact = r.replace(/\/+$/, "") || "/";
  return p === exact ? 1000 + exact.length : 0;
}

export type I18n = Record<string, Record<string, string> | undefined>;
export function parseI18n(raw: string | null | undefined): I18n {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as I18n) : {};
  } catch {
    return {};
  }
}
export type StepDTO = {
  id: number; title: string; body: string; checklist: string[]; selector: string | null; route: string | null;
  placement: "auto" | "top" | "bottom" | "left" | "right"; pose: CharacterPose | null; mood: CharacterMood | null;
  image: string | null; video: string | null; ctaLabel: string | null; ctaHref: string | null; i18n: I18n;
};
export type ProgressDTO = { status: "started" | "completed" | "skipped" | "dismissed"; step: number; max: number; runs: number } | null;
export type TourDTO = {
  id: number; slug: string; kind: "tour" | "tip"; panel: string; route: string; audience: string; title: string; summary: string; i18n: I18n;
  pose: CharacterPose; minutes: number; autoOffer: boolean; nextSlug: string | null; learnHref: string | null; video: string | null; cover: string | null;
  stepCount: number; steps: StepDTO[]; progress: ProgressDTO; score: number; draft?: boolean;
};

/** Pick a field in the reader's language, falling back to English. */
export function tx(base: string, i18n: I18n | undefined, lang: string, key: string): string {
  if (lang === "en") return base;
  const v = i18n?.[lang]?.[key];
  return v && v.trim() ? v : base;
}
export function txList(base: string[], i18n: I18n | undefined, lang: string, key = "checklist"): string[] {
  if (lang === "en") return base;
  const v = i18n?.[lang]?.[key];
  return v && v.trim() ? v.split("\n").map((s) => s.trim()).filter(Boolean) : base;
}

/** A selector is a plain CSS selector — no markup, no braces, bounded length. */
export function safeSelector(s: string): string | null {
  const v = s.trim();
  if (!v) return null;
  if (v.length > 240 || /[<>{};\\]|javascript:/i.test(v)) return null;
  return v;
}
/** Routes the tour may send people to: same-site paths only. */
export function safePath(s: string | null | undefined): string | null {
  const v = (s ?? "").trim();
  if (!v) return null;
  return /^\/(?!\/)[A-Za-z0-9\-._~/?=&%#*]*$/.test(v) && v.length <= 200 ? v : null;
}

export type StepText = { title: string; body: string; checklist: string[]; ctaLabel: string | null };
export const stepText = (s: StepDTO, lang: string): StepText => ({
  title: tx(s.title, s.i18n, lang, "title"),
  body: tx(s.body, s.i18n, lang, "body"),
  checklist: txList(s.checklist, s.i18n, lang),
  ctaLabel: s.ctaLabel ? tx(s.ctaLabel, s.i18n, lang, "cta") : null,
});
export const tourText = (t: Pick<TourDTO, "title" | "summary" | "i18n">, lang: string) => ({ title: tx(t.title, t.i18n, lang, "title"), summary: tx(t.summary, t.i18n, lang, "summary") });

/** Copy for the buttons and labels around a tour, per language. */
export const UI_TEXT: Record<string, Record<string, string>> = {
  en: { help: "Help & tutorials", here: "On this page", more: "More guides for this area", all: "See every tutorial", start: "Start", resume: "Resume", replay: "Replay", done: "Done", next: "Next", back: "Back", skip: "Skip tour", pause: "Pause", step: "Step", of: "of", helpful: "Was this helpful?", yes: "Yes", no: "Not really", thanks: "Thanks for telling us.", offer: "Want a quick tour of this page?", show: "Show me", later: "Not now", nothing: "No guided tour for this page yet. Pick one from the list below, or browse every tutorial.", finished: "You finished this tour.", nextUp: "Next up", min: "min", language: "Language", paused: "Tour paused. Open Help to carry on.", unavailable: "That tutorial is not available for your account.", learn: "Learn more in the Academy", talk: "Talk to our team", gotIt: "Got it", tip: "Tip" },
  hi: { help: "मदद और ट्यूटोरियल", here: "इस पेज पर", more: "इस हिस्से के और गाइड", all: "सभी ट्यूटोरियल देखें", start: "शुरू करें", resume: "जारी रखें", replay: "फिर से देखें", done: "पूरा", next: "आगे", back: "पीछे", skip: "टूर छोड़ें", pause: "रोकें", step: "चरण", of: "में से", helpful: "क्या यह काम का था?", yes: "हाँ", no: "ज़्यादा नहीं", thanks: "बताने के लिए धन्यवाद।", offer: "इस पेज का छोटा सा टूर देखना चाहेंगे?", show: "दिखाइए", later: "अभी नहीं", nothing: "इस पेज के लिए अभी कोई गाइडेड टूर नहीं है। नीचे की सूची से चुनें या सभी ट्यूटोरियल देखें।", finished: "आपने यह टूर पूरा कर लिया।", nextUp: "अगला", min: "मिनट", language: "भाषा", paused: "टूर रुका हुआ है। आगे बढ़ने के लिए मदद खोलें।", unavailable: "यह ट्यूटोरियल आपके खाते के लिए उपलब्ध नहीं है।", learn: "अकादमी में और सीखें", talk: "हमारी टीम से बात करें", gotIt: "समझ गया", tip: "सुझाव" },
};
export const ui = (lang: string, key: string) => UI_TEXT[lang]?.[key] ?? UI_TEXT.en![key] ?? key;
