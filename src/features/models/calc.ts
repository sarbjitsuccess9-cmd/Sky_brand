// Pure helpers for dates, nights and prices (no I/O, safe on server and client). Dates are plain "YYYY-MM-DD" strings and times "HH:MM",
// treated as the business's local (India) time, so servers in any time zone give the same answer.
import type { OfferData } from "./models";

export const IST_MS = 5.5 * 3600 * 1000;
/** "YYYY-MM-DD HH:MM" in India time right now. */
export function istNow(): string { return new Date(Date.now() + IST_MS).toISOString().slice(0, 16).replace("T", " "); }
export const istToday = () => istNow().slice(0, 10);
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
export const dow = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Every night from `from` (check-in) up to but not including `to` (check-out). */
export function nightsBetween(from: string, to: string): string[] {
  const n = diffDays(from, to);
  return n > 0 && n <= 90 ? Array.from({ length: n }, (_, i) => addDays(from, i)) : [];
}
/** Price of one night: a seasonal price when the night falls in a season, else the base price. */
export function nightPrice(night: string, base: number, seasons: OfferData["seasons"]): number {
  const s = (seasons ?? []).find((x) => night >= x.from && night <= x.to);
  return s ? s.price : base;
}
export const money = (n: number) => Math.round(n * 100) / 100;

/** "12 Jan 2027, 6:30 pm" from a "YYYY-MM-DD HH:MM[:SS]" string, without time-zone shifts. */
export function showWhen(s: string | Date | null | undefined): string {
  if (!s) return "";
  const t = typeof s === "string" ? s.replace("T", " ") : new Date(s.getTime() + IST_MS).toISOString().slice(0, 19).replace("T", " ");
  const [d, tm = ""] = t.split(" ");
  if (!d) return "";
  const date = new Date(d + "T00:00:00Z");
  const base = date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (!tm) return base;
  const m = minutes(tm.slice(0, 5));
  const h = Math.floor(m / 60) % 12 || 12;
  return `${base}, ${h}:${String(m % 60).padStart(2, "0")} ${m >= 720 ? "pm" : "am"}`;
}
export const showDate = (s: string | Date | null | undefined) => (s ? showWhen(typeof s === "string" ? s.slice(0, 10) : s).replace(/, \d+:\d+ [ap]m$/, "") : "");

/** Booking code people can read out: no 0/O/1/I. */
export function newCode(): string {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "SB-";
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(7));
  for (const b of bytes) out += A[b % A.length];
  return out;
}
