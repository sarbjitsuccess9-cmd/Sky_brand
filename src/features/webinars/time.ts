// Timezone helpers for webinars (no libraries; Intl only). Safe on server and client.

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    if (fmtCache.size > 100) fmtCache.clear();
    fmtCache.set(tz, f);
  }
  return f;
}

/** Offset of `tz` from UTC at instant `ms`, in minutes. */
export function tzOffsetMin(tz: string, ms: number): number {
  const p = Object.fromEntries(dtf(tz).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** "2026-12-10T19:00" typed as wall-clock time in `tz` → UTC "YYYY-MM-DD HH:MM:SS". */
export function zonedInputToUtc(local: string, tz: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let ms = wall - tzOffsetMin(tz, wall) * 60000;
  ms = wall - tzOffsetMin(tz, ms) * 60000; // second pass settles DST edges
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ");
}

/** UTC "YYYY-MM-DD HH:MM:SS" → "YYYY-MM-DDTHH:MM" wall-clock in `tz` (for <input type=datetime-local>). */
export function utcToZonedInput(sql: string, tz: string): string {
  const ms = new Date(`${sql.replace(" ", "T")}Z`).getTime();
  return new Date(ms + tzOffsetMin(tz, ms) * 60000).toISOString().slice(0, 16);
}

export function fmt(d: Date, tz: string, opts: Intl.DateTimeFormatOptions, locale = "en-IN") {
  return new Intl.DateTimeFormat(locale, { timeZone: tz, ...opts }).format(d);
}

export const IST = "Asia/Kolkata";
export const dateLong = (d: Date, tz = IST) => fmt(d, tz, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const dateShort = (d: Date, tz = IST) => fmt(d, tz, { day: "numeric", month: "short" });
export const timeShort = (d: Date, tz = IST) => fmt(d, tz, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap])m/i, (_, x: string) => ` ${x.toUpperCase()}M`);
const ABBR: Record<string, string> = { "Asia/Kolkata": "IST", "Asia/Dubai": "GST", "Asia/Singapore": "SGT", "Asia/Kathmandu": "NPT", "Asia/Dhaka": "BST", "Australia/Sydney": "AEST" };
export const tzAbbr = (d: Date, tz = IST) => ABBR[tz] ?? fmt(d, tz, { timeZoneName: "short" }, "en-US").split(" ").pop() ?? tz;
/** Calendar day key "YYYY-MM-DD" in a zone. */
export const dayKey = (d: Date, tz = IST) => fmt(d, tz, { year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA");
