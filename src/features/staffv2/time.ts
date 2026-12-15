// India-time helpers (no server-only: also used by client components that show shift times). Offices run on IST.
export const IST = "Asia/Kolkata";
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export type IstParts = { date: string; weekday: number; minutes: number; label: string };

/** Wall-clock parts of `d` in India time. */
export function istParts(d: Date = new Date()): IstParts {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(d)) p[x.type] = x.value;
  const hh = Number(p.hour) % 24;
  const mm = Number(p.minute);
  return { date: `${p.year}-${p.month}-${p.day}`, weekday: DAYS.findIndex((w) => w === p.weekday), minutes: hh * 60 + mm, label: `${p.hour}:${p.minute}` };
}

export const fmtMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const parseHHMM = (s: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h <= 24 && mi < 60 ? h * 60 + mi : null;
};
/** Date → "YYYY-MM-DD" of the previous / next calendar day (pure string maths, no timezone). */
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type Window = { start: number; end: number };
export type HoursInput = {
  /** weekly windows for today's weekday, [] = closed that day; null = this person has no hours rules at all (unrestricted) */
  weekly: { weekday: number; start: number; end: number }[] | null;
  /** roster rows for today's date; when present they replace the weekly windows for the day */
  roster: Window[];
  holiday: string | null;
  onLeave: boolean;
  pass: boolean;
  exempt: boolean;
};
export type HoursDecision = { ok: true; restricted: boolean; endMin: number | null; minutesLeft: number | null } | { ok: false; reason: "outside_hours" | "holiday" | "on_leave"; nextStart: number | null };

/** Pure decision: may someone with this schedule be in the console at `now` (IST parts)? */
export function decideHours(i: HoursInput, now: IstParts): HoursDecision {
  if (i.exempt) return { ok: true, restricted: false, endMin: null, minutesLeft: null };
  if (i.pass) return { ok: true, restricted: false, endMin: null, minutesLeft: null };
  if (i.weekly === null && i.roster.length === 0 && !i.holiday && !i.onLeave) return { ok: true, restricted: false, endMin: null, minutesLeft: null };
  if (i.onLeave) return { ok: false, reason: "on_leave", nextStart: null };
  if (i.holiday && (i.weekly !== null || i.roster.length)) return { ok: false, reason: "holiday", nextStart: null };
  if (i.weekly === null && i.roster.length === 0) return { ok: true, restricted: false, endMin: null, minutesLeft: null };
  const todays: Window[] = i.roster.length ? i.roster : (i.weekly ?? []).filter((w) => w.weekday === now.weekday).map((w) => ({ start: w.start, end: w.end }));
  const hit = todays.find((w) => now.minutes >= w.start && now.minutes < w.end);
  if (hit) return { ok: true, restricted: true, endMin: hit.end, minutesLeft: hit.end - now.minutes };
  const next = todays.filter((w) => w.start > now.minutes).sort((a, b) => a.start - b.start)[0];
  return { ok: false, reason: "outside_hours", nextStart: next?.start ?? null };
}

/** Does an IP match one rule? exact, `1.2.3.*`, or IPv4 CIDR. */
export function ipMatches(ip: string, pattern: string): boolean {
  const p = pattern.trim();
  const x = ip.replace(/^::ffff:/, "");
  if (!p) return false;
  if (p === x || p === "*") return true;
  if (p.endsWith("*")) return x.startsWith(p.slice(0, -1));
  const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(p);
  if (m) {
    const toInt = (s: string) => s.split(".").reduce((a, b) => (a << 8) + (Number(b) & 255), 0) >>> 0;
    const bits = Number(m[2]);
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(x) || bits > 32) return false;
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (toInt(x) & mask) === (toInt(m[1]!) & mask);
  }
  return false;
}
