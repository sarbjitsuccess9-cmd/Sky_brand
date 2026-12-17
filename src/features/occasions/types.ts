// Shapes shared by the server (queries) and the browser (provider, banner, splash). No server-only imports here.

export type Tone = "festive" | "calm" | "solemn";

/** One occasion that is inside its window around the current date (compact: this is embedded in cached HTML). */
export type OccItem = {
  slug: string;
  name: string;
  motif: string;
  tone: Tone;
  cat: string;
  pri: number;
  /** first and last visible day (start - lead .. end + tail), ISO yyyy-mm-dd in IST */
  from: string;
  to: string;
  /** the day itself (first day of the observance) and its last day */
  start: string;
  end: string;
  a: string | null; // wordmark gradient override
  b: string | null;
  headline: string;
  subline: string;
  cta: { label: string; href: string } | null;
  hist: { title: string; body: string } | null;
  logo: boolean;
  banner: boolean;
  app: boolean;
};

export type RushWin = {
  id: number;
  label: string;
  days: string; // Mon..Sun, '1' = on
  s: number; // start minute (IST)
  e: number; // end minute, exclusive
  headline: string;
  offer: string;
  cta: { label: string; href: string } | null;
  style: "glow" | "pulse" | "sweep";
};

export type OccSettings = { logo: boolean; banner: boolean; splash: boolean; icons: boolean; rush: boolean; region: "in" | "global"; tz: number };

/** What the page shell hands to the browser. Contains nothing personal, so cached pages can carry it. */
export type OccSlice = { today: string; settings: OccSettings; items: OccItem[]; rush: RushWin[] };

export const DEFAULT_SETTINGS: OccSettings = { logo: true, banner: true, splash: true, icons: true, rush: true, region: "in", tz: 330 };
