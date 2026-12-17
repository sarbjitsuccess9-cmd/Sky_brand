import "server-only";
import { exec, one, query } from "@/lib/db";
import { getDisplayConfig } from "./config";
import { computeDisplay, type DPt, type Keyframe, type KeyKind, type Ease, type RealPt } from "./display";
import { DAY, HOUR, parseNaive, toNaive } from "./shared";

/** Server side of the admin-mapped chart: keyframes (sky_market_keyframes) and the persisted user line (sky_market_display). */

type KeyRow = { id: number; kind: KeyKind; at: string; until: string | null; value: number | null; ease: Ease; note: string | null; updated_at: string; updated_by: number | null };
const toKey = (r: KeyRow): Keyframe => ({ id: Number(r.id), kind: r.kind, at: parseNaive(r.at), until: r.until ? parseNaive(r.until) : null, value: r.value === null ? null : Number(r.value), ease: r.ease, note: r.note });

export async function activeKeyframes(): Promise<Keyframe[]> {
  const rows = await query<KeyRow>("SELECT id, kind, at_time AS at, until_time AS until, value, ease, note, updated_at, updated_by FROM sky_market_keyframes WHERE series = 'index' AND status = 'active' ORDER BY at_time, id").catch(() => []);
  return rows.map(toKey);
}

/** A cheap fingerprint of the active map; the editor sends it back so two admins cannot silently overwrite each other. */
export async function mapRevision(): Promise<string> {
  const r = await one<{ n: number; m: string | null; s: number | null }>("SELECT COUNT(*) AS n, MAX(updated_at) AS m, SUM(id) AS s FROM sky_market_keyframes WHERE series = 'index' AND status = 'active'").catch(() => null);
  return `${r?.n ?? 0}:${r?.m ?? ""}:${r?.s ?? 0}`;
}

export async function recentMapHistory(n = 8) {
  return query<{ id: number; kind: string; at: string; until: string | null; value: number | null; status: string; updated_at: string; cleared_at: string | null }>(
    "SELECT id, kind, at_time AS at, until_time AS until, value, status, updated_at, cleared_at FROM sky_market_keyframes WHERE series = 'index' ORDER BY id DESC LIMIT ?", [n]).catch(() => []);
}

export async function platformNow(): Promise<number> {
  const r = await one<{ h: string }>("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:00:00') AS h");
  return parseNaive(r!.h);
}

/** Real hourly index points since `sinceMs`. */
export async function realIndex(sinceMs: number): Promise<RealPt[]> {
  const rows = await query<{ t: string; v: number; s: number }>("SELECT bucket_at AS t, value AS v, is_seed AS s FROM sky_market_ticks WHERE series = 'index' AND bucket_at >= ? ORDER BY bucket_at", [toNaive(sinceMs)]).catch(() => []);
  return rows.map((r) => ({ t: parseNaive(r.t), v: Number(r.v), seed: Number(r.s) === 1 }));
}

type DRow = { t: string; v: number; src: DPt["src"]; s: number };
const toD = (r: DRow): DPt => ({ t: parseNaive(r.t), v: Number(r.v), src: r.src, seed: Number(r.s) === 1 });

/** The persisted user line since `sinceMs`, oldest first. */
export async function storedDisplay(sinceMs: number): Promise<DPt[]> {
  const rows = await query<DRow>("SELECT bucket_at AS t, value AS v, src, is_seed AS s FROM sky_market_display WHERE series = 'index' AND bucket_at >= ? ORDER BY bucket_at", [toNaive(sinceMs)]).catch(() => []);
  return rows.map(toD);
}

const HISTORY_DAYS = 95;
let advancing: Promise<void> | null = null;

/**
 * Bring the user line up to date. Hours up to two hours before the newest real tick are frozen (the newest real hours are still filling in);
 * `rebuildFrom` first deletes everything from that hour on so an edited map re-draws exactly the affected stretch.
 */
export async function advanceDisplay(opts: { rebuildFrom?: number | "all" } = {}): Promise<void> {
  if (advancing && !opts.rebuildFrom) return advancing;
  const run = (async () => {
    const cfg = await getDisplayConfig();
    const keys = await activeKeyframes();
    const nowH = await platformNow();
    const lastReal = await one<{ t: string | null }>("SELECT MAX(bucket_at) AS t FROM sky_market_ticks WHERE series = 'index'").catch(() => null);
    if (!lastReal?.t) return;
    const lastRealT = parseNaive(lastReal.t);
    // the map may carry the line on to "now" even when the real series lags; with no map it ends where the real data ends
    const end = cfg.mapEnabled && keys.length ? Math.max(lastRealT, nowH) : lastRealT;
    if (opts.rebuildFrom === "all") await exec("DELETE FROM sky_market_display WHERE series = 'index'");
    else if (typeof opts.rebuildFrom === "number") await exec("DELETE FROM sky_market_display WHERE series = 'index' AND bucket_at >= ?", [toNaive(opts.rebuildFrom)]);
    const last = await one<{ t: string | null }>("SELECT MAX(bucket_at) AS t FROM sky_market_display WHERE series = 'index'");
    const lastT = last?.t ? parseNaive(last.t) : null;
    // never freeze the in-progress real hours: re-draw from 2 h before the end of the real data
    const redo = Math.min(lastT === null ? Infinity : lastT + HOUR, end - 2 * HOUR);
    if (lastT !== null && lastT > end) await exec("DELETE FROM sky_market_display WHERE series = 'index' AND bucket_at > ?", [toNaive(end)]); // the map was switched off: the line ends where the real data ends
    const first = Math.max(end - HISTORY_DAYS * DAY, 0);
    const startFrom = lastT === null ? first : Math.max(first, redo - 26 * HOUR);
    const real = await realIndex(startFrom - 2 * HOUR);
    if (!real.length) return;
    const prefix = lastT === null ? [] : (await storedDisplay(startFrom)).filter((p) => p.t < redo);
    const pts = computeDisplay(lastT === null ? real.filter((p) => p.t >= first) : real, keys, cfg, { prefix, end });
    for (let i = 0; i < pts.length; i += 500) {
      const chunk = pts.slice(i, i + 500);
      await exec(
        `INSERT INTO sky_market_display (series, bucket_at, value, src, is_seed) VALUES ${chunk.map(() => "('index',?,?,?,?)").join(",")}
         ON DUPLICATE KEY UPDATE value = VALUES(value), src = VALUES(src), is_seed = VALUES(is_seed)`,
        chunk.flatMap((p) => [toNaive(p.t), p.v, p.src, p.seed ? 1 : 0]),
      );
    }
  })();
  if (!opts.rebuildFrom) { advancing = run.finally(() => { advancing = null; }); return advancing; }
  return run;
}
