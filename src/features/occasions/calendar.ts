// Pure date helpers for the occasion calendar (client- and server-safe). All "days" are ISO yyyy-mm-dd strings in IST.
import type { OccItem, RushWin } from "./types";

export const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** The calendar day in the platform time zone (default IST, UTC+5:30) for an instant. */
export function dayAt(ms: number, tzMin = 330): string {
  const d = new Date(ms + tzMin * 60_000);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}
/** Minutes after midnight and weekday (0 = Monday) in the platform time zone. */
export function clockAt(ms: number, tzMin = 330): { min: number; dow: number; sec: number } {
  const d = new Date(ms + tzMin * 60_000);
  return { min: d.getUTCHours() * 60 + d.getUTCMinutes(), sec: d.getUTCSeconds(), dow: (d.getUTCDay() + 6) % 7 };
}
const toUtc = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const addDays = (day: string, n: number): string => {
  const d = new Date(toUtc(day) + n * 86_400_000);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
};
export const diffDays = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / 86_400_000);

/** The items whose visible window contains `today`, best first (priority, then the one whose day is nearest). */
export function activeOn(items: OccItem[], today: string): OccItem[] {
  return items
    .filter((i) => i.from <= today && today <= i.to)
    .sort((a, b) => b.pri - a.pri || Math.abs(diffDays(today, a.start)) - Math.abs(diffDays(today, b.start)) || a.slug.localeCompare(b.slug));
}

export type Phase = "before" | "on" | "after";
export function phaseOf(i: Pick<OccItem, "start" | "end">, today: string): Phase {
  return today < i.start ? "before" : today > i.end ? "after" : "on";
}
/** "Today", "Tomorrow", "In 3 days", or "" when the day is over. */
export function whenText(i: Pick<OccItem, "start" | "end">, today: string): string {
  const p = phaseOf(i, today);
  if (p === "on") return i.start === i.end ? "Today" : "On now";
  if (p === "after") return "";
  const n = diffDays(today, i.start);
  return n === 1 ? "Tomorrow" : `In ${n} days`;
}

/** The rush window that is on right now (and minutes left in it), or null. */
export function rushNow(rush: RushWin[], ms: number, tzMin = 330): { win: RushWin; leftMin: number } | null {
  const { min, dow } = clockAt(ms, tzMin);
  for (const w of rush) {
    if (w.days[dow] === "1" && min >= w.s && min < w.e) return { win: w, leftMin: w.e - min };
  }
  return null;
}
export const hhmm = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ""} ${h < 12 ? "am" : "pm"}`;
};
export const leftText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${Math.max(min, 1)} min`);

/** Fixed month/day instance for a year, or null (29 Feb in a common year). */
export function fixedIn(year: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(year, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? iso(year, m, d) : null;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "25 Dec 2026" or "11-19 Oct 2026" (en dash). */
export function fmtRange(start: string, end: string): string {
  const [y1, m1, d1] = start.split("-").map(Number);
  const [y2, m2, d2] = end.split("-").map(Number);
  if (start === end) return `${d1} ${MON[m1 - 1]} ${y1}`;
  if (y1 === y2 && m1 === m2) return `${d1}\u2013${d2} ${MON[m1 - 1]} ${y1}`;
  return `${d1} ${MON[m1 - 1]}${y1 === y2 ? "" : ` ${y1}`} \u2013 ${d2} ${MON[m2 - 1]} ${y2}`;
}
export const monthName = (iso: string) => ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(iso.slice(5, 7)) - 1];
