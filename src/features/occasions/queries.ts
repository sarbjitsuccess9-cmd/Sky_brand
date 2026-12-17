import "server-only";
import { query, one } from "@/lib/db";
import { memo } from "@/lib/memo";
import { addDays, dayAt, fixedIn, iso } from "./calendar";
import { DEFAULT_SETTINGS, type OccItem, type OccSettings, type OccSlice, type RushWin, type Tone } from "./types";

export type OccRow = {
  id: number; slug: string; name: string; region: string; category: string; tone: Tone; motif: string; color_a: string | null; color_b: string | null;
  fixed_month: number | null; fixed_day: number | null; lead_days: number; tail_days: number; priority: number;
  headline: string | null; subline: string | null; cta_label: string | null; cta_href: string | null; history_title: string | null; history_body: string | null;
  logo_on: number; banner_on: number; history_on: number; app_on: number; enabled: number; is_seed: number; sort_order: number; updated_at: string;
};
export type DateRow = { id: number; occasion_id: number; starts_on: string; ends_on: string; note: string | null };
export type Instance = { start: string; end: string; note?: string | null };

const TABLES = ["sky_occasions", "sky_occasion_dates", "sky_occasion_settings", "sky_rush_windows"];
const day = (v: unknown) => (v instanceof Date ? iso(v.getFullYear(), v.getMonth() + 1, v.getDate()) : String(v).slice(0, 10));

export async function getSettings(): Promise<OccSettings> {
  try {
    const rows = await memo("occ:settings", 30_000, () => query<{ skey: string; svalue: string | null }>("SELECT skey, svalue FROM sky_occasion_settings"), ["sky_occasion_settings"]);
    const m = new Map(rows.map((r) => [r.skey, r.svalue ?? ""]));
    const on = (k: string, d: boolean) => (m.has(k) ? m.get(k) === "1" : d);
    const tz = Number(m.get("tz_minutes"));
    return {
      logo: on("logo_on", true), banner: on("banner_on", true), splash: on("splash_on", true), icons: on("icons_on", true), rush: on("rush_on", true),
      region: m.get("region") === "global" ? "global" : "in", tz: Number.isFinite(tz) && tz >= -720 && tz <= 840 ? tz : DEFAULT_SETTINGS.tz,
    };
  } catch {
    return DEFAULT_SETTINGS; // tables not migrated yet: behave as "no occasions"
  }
}

async function loadAll(): Promise<{ rows: OccRow[]; dates: Map<number, DateRow[]> }> {
  return memo(
    "occ:all",
    30_000,
    async () => {
      const [rows, ds] = await Promise.all([
        query<OccRow>("SELECT * FROM sky_occasions ORDER BY sort_order, id"),
        query<DateRow>("SELECT id, occasion_id, starts_on, ends_on, note FROM sky_occasion_dates ORDER BY starts_on"),
      ]);
      const dates = new Map<number, DateRow[]>();
      for (const d of ds) {
        const row = { ...d, starts_on: day(d.starts_on), ends_on: day(d.ends_on) };
        (dates.get(d.occasion_id) ?? dates.set(d.occasion_id, []).get(d.occasion_id)!).push(row);
      }
      return { rows, dates };
    },
    TABLES,
  );
}

/** Every observance of one occasion in the given years (fixed month/day + explicit date rows). */
export function instancesOf(r: Pick<OccRow, "fixed_month" | "fixed_day">, dates: DateRow[], years: number[]): Instance[] {
  const out: Instance[] = [];
  if (r.fixed_month && r.fixed_day) for (const y of years) { const d = fixedIn(y, r.fixed_month, r.fixed_day); if (d) out.push({ start: d, end: d }); }
  for (const d of dates) out.push({ start: d.starts_on, end: d.ends_on, note: d.note });
  return out.sort((a, b) => (a.start < b.start ? -1 : 1));
}

const fill = (s: string | null, start: string) => (s ?? "").replace(/\{year\}/g, start.slice(0, 4));
const settle = (r: OccRow, st: OccSettings) => r.enabled === 1 && (st.region === "in" || r.region === "global");

function toItem(r: OccRow, i: Instance): OccItem {
  return {
    slug: r.slug, name: r.name, motif: r.motif, tone: r.tone, cat: r.category, pri: r.priority,
    from: addDays(i.start, -r.lead_days), to: addDays(i.end, r.tail_days), start: i.start, end: i.end, a: r.color_a, b: r.color_b,
    headline: fill(r.headline, i.start) || r.name, subline: fill(r.subline, i.start),
    cta: r.cta_label && r.cta_href ? { label: r.cta_label, href: r.cta_href } : null,
    hist: r.history_on === 1 && r.history_title && r.history_body ? { title: r.history_title, body: r.history_body } : null,
    logo: r.logo_on === 1, banner: r.banner_on === 1, app: r.app_on === 1,
  };
}

const rushRow = (r: { id: number; label: string; days: string; start_min: number; end_min: number; headline: string | null; offer: string | null; cta_label: string | null; cta_href: string | null; style: string }): RushWin => ({
  id: r.id, label: r.label, days: r.days.padEnd(7, "1").slice(0, 7), s: r.start_min, e: r.end_min, headline: r.headline || r.label, offer: r.offer ?? "",
  cta: r.cta_label && r.cta_href ? { label: r.cta_label, href: r.cta_href } : null, style: r.style === "pulse" || r.style === "sweep" ? r.style : "glow",
});

export async function getRushWindows(onlyEnabled = true): Promise<(RushWin & { enabled: number })[]> {
  try {
    const rows = await memo(
      "occ:rush",
      30_000,
      () => query<Parameters<typeof rushRow>[0] & { enabled: number }>("SELECT * FROM sky_rush_windows ORDER BY sort_order, start_min, id"),
      ["sky_rush_windows"],
    );
    return rows.filter((r) => !onlyEnabled || r.enabled === 1).map((r) => ({ ...rushRow(r), enabled: r.enabled }));
  } catch {
    return [];
  }
}

/**
 * What the shell embeds in cached pages: the occasions whose visible window overlaps [today - 1, today + 3] (a page can be served a
 * little late, and the browser re-decides with its own clock), the switches, and the enabled rush windows. Small and non-personal.
 */
export async function getSlice(nowMs = Date.now()): Promise<OccSlice> {
  const st = await getSettings();
  const today = dayAt(nowMs, st.tz);
  try {
    const { rows, dates } = await loadAll();
    const y = Number(today.slice(0, 4));
    const items: OccItem[] = [];
    for (const r of rows) {
      if (!settle(r, st)) continue;
      for (const i of instancesOf(r, dates.get(r.id) ?? [], [y - 1, y, y + 1])) {
        const it = toItem(r, i);
        if (it.to >= addDays(today, -1) && it.from <= addDays(today, 3)) items.push(it);
      }
    }
    const rush = st.rush ? (await getRushWindows(true)).map(({ enabled: _e, ...w }) => w) : [];
    return { today, settings: st, items, rush };
  } catch {
    return { today, settings: { ...st, logo: false, banner: false, splash: false, icons: false }, items: [], rush: [] };
  }
}

/** One occasion as the browser needs it (preview, app): its current or next observance, ignoring the on/off switch. */
export async function itemFor(slug: string): Promise<OccItem | null> {
  const st = await getSettings();
  const got = await getBySlug(slug);
  if (!got) return null;
  const today = dayAt(Date.now(), st.tz);
  const y = Number(today.slice(0, 4));
  const all = instancesOf(got.occ, got.dates, [y - 1, y, y + 1]);
  const pick = all.find((i) => i.end >= today) ?? all[all.length - 1] ?? { start: today, end: today };
  return toItem(got.occ, pick);
}

export type CalendarEntry = { occ: OccRow; start: string; end: string; note: string | null | undefined; days: number };

/** Observances from `today` on (including those still running), for the public calendar and the admin list. */
export async function upcoming(opts: { from?: string; limit?: number; includeOff?: boolean } = {}): Promise<CalendarEntry[]> {
  const st = await getSettings();
  const from = opts.from ?? dayAt(Date.now(), st.tz);
  const { rows, dates } = await loadAll();
  const y = Number(from.slice(0, 4));
  const out: CalendarEntry[] = [];
  for (const r of rows) {
    if (!opts.includeOff && !settle(r, st)) continue;
    for (const i of instancesOf(r, dates.get(r.id) ?? [], [y, y + 1])) {
      if (i.end >= from) out.push({ occ: r, start: i.start, end: i.end, note: i.note, days: Math.round((Date.parse(i.start) - Date.parse(from)) / 86_400_000) });
    }
  }
  out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : b.occ.priority - a.occ.priority));
  return opts.limit ? out.slice(0, opts.limit) : out;
}

export async function listOccasions(): Promise<{ rows: OccRow[]; dates: Map<number, DateRow[]> }> {
  return loadAll();
}

export async function getBySlug(slug: string): Promise<{ occ: OccRow; dates: DateRow[] } | null> {
  const { rows, dates } = await loadAll();
  const occ = rows.find((r) => r.slug === slug);
  return occ ? { occ, dates: dates.get(occ.id) ?? [] } : null;
}

export async function getById(id: number): Promise<{ occ: OccRow; dates: DateRow[] } | null> {
  const row = await one<OccRow>("SELECT * FROM sky_occasions WHERE id = ?", [id]);
  if (!row) return null;
  const ds = await query<DateRow>("SELECT id, occasion_id, starts_on, ends_on, note FROM sky_occasion_dates WHERE occasion_id = ? ORDER BY starts_on", [id]);
  return { occ: row, dates: ds.map((d) => ({ ...d, starts_on: day(d.starts_on), ends_on: day(d.ends_on) })) };
}
