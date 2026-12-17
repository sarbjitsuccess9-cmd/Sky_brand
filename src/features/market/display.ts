// The "what users see" engine of the Sky market chart. Pure and client-safe (no server-only): the server writes the persisted
// series with it, and the admin editor runs the very same function in the browser for "preview as user".
//
//   target(t)  = the mapped path (admin keyframes) when one covers t, otherwise the REAL index
//   display(t) = display(t-1h) moved towards target(t), never faster than
//                  · maxStepPct  % per hour   (the slew cap — the line glides, it never jumps)
//                  · maxDayPct   % per 24 h   (a second, longer-horizon cap)
// Mapped targets also get a tiny, bounded, deterministic wobble (noisePct) so a drawn curve does not look ruled.
// Everything is a pure function of (real series, keyframes, settings): the same inputs always draw the same line.
import { HOUR, type Pt } from "./shared";

export type KeyKind = "point" | "hold" | "pause";
export type Ease = "smooth" | "linear" | "step";
export type Keyframe = { id: number; kind: KeyKind; at: number; until: number | null; value: number | null; ease: Ease; note?: string | null };
export type DisplayCfg = { mapEnabled: boolean; maxStepPct: number; maxDayPct: number; noisePct: number };
export type DisplaySrc = "real" | "map" | "hold" | "pause";
export type DPt = Pt & { src: DisplaySrc; seed: boolean };
export type RealPt = Pt & { seed: boolean };

export const DISPLAY_DEFAULTS: DisplayCfg = { mapEnabled: true, maxStepPct: 1.2, maxDayPct: 15, noisePct: 0.25 };
export const LIMITS = { stepPct: [0.2, 5], dayPct: [2, 60], noisePct: [0, 1.5], value: [5, 1000], maxKeys: 60, maxRangeDays: 30, pastDays: 120, futureDays: 90 } as const;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 1000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hash = (n: number) => {
  let x = Math.imul(n | 0, 0x85ebca6b) ^ 0x9e3779b1;
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return ((x >>> 0) / 4294967295) * 2 - 1;
};
const lattice = (u: number, period: number, salt: number) => {
  const k = Math.floor(u / period);
  const f = u / period - k;
  const s = f * f * (3 - 2 * f);
  return hash(k + salt) * (1 - s) + hash(k + 1 + salt) * s;
};
/** Smooth deterministic noise in [-1, 1] for an hour. */
export const wobble = (t: number) => { const h = t / HOUR; return clamp(0.65 * lattice(h, 6, 11) + 0.35 * lattice(h, 2.3, 97), -1, 1); };

export const easeFn = (e: Ease, f: number) => (e === "linear" ? f : e === "step" ? 0 : f * f * (3 - 2 * f));
const snapHour = (ms: number) => Math.round(ms / HOUR) * HOUR;

/** Keep only keyframes the engine can use (right shape, finite numbers), sorted by start. */
export function usableKeys(keys: Keyframe[]): Keyframe[] {
  return keys
    .filter((k) => Number.isFinite(k.at) && (k.kind === "pause" ? k.until !== null && k.until > k.at : k.kind === "hold" ? k.until !== null && k.until > k.at && k.value !== null && Number.isFinite(k.value) : k.value !== null && Number.isFinite(k.value)))
    .sort((a, b) => a.at - b.at || a.id - b.id);
}

/** The mapped path's value at t, or null when no node/hold covers t. */
export function mappedTarget(keys: Keyframe[], t: number): { v: number; src: "map" | "hold" } | null {
  for (const k of keys) if (k.kind === "hold" && k.at <= t && t < k.until!) return { v: k.value!, src: "hold" };
  const pts = keys.filter((k) => k.kind === "point");
  if (!pts.length || t < pts[0]!.at || t > pts[pts.length - 1]!.at) return null;
  let i = 0;
  while (i < pts.length - 1 && pts[i + 1]!.at <= t) i++;
  const a = pts[i]!, b = pts[i + 1];
  if (!b) return { v: a.value!, src: "map" };
  const f = (t - a.at) / (b.at - a.at);
  return { v: a.value! + (b.value! - a.value!) * easeFn(a.ease, f), src: "map" };
}

/**
 * Compute display points hour by hour.
 *  real    hourly real index points (oldest first); hours after the last one carry its value forward
 *  prefix  the display points already fixed before `startT` (oldest first) — the slew chain continues from the last of them
 *  end     last hour to compute (inclusive)
 * Returns only the NEW points (after the prefix).
 */
export function computeDisplay(real: RealPt[], keysIn: Keyframe[], cfg: DisplayCfg, opts: { prefix?: DPt[]; end: number }): DPt[] {
  if (!real.length) return [];
  const keys = cfg.mapEnabled ? usableKeys(keysIn) : [];
  const pauses = keys.filter((k) => k.kind === "pause");
  const prefix = opts.prefix ?? [];
  const startT = prefix.length ? prefix[prefix.length - 1]!.t + HOUR : real[0]!.t;
  const out: DPt[] = [];
  const tail = [...prefix.slice(-25)];
  let ri = 0;
  let cur = real[0]!;
  const stepCap = cfg.maxStepPct / 100;
  const dayCap = cfg.maxDayPct / 100;
  const noise = cfg.noisePct / 100;
  for (let t = startT; t <= opts.end; t += HOUR) {
    while (ri < real.length && real[ri]!.t <= t) cur = real[ri++]!;
    const prev = tail[tail.length - 1];
    const realHere = cur.t <= t ? cur : real[0]!;
    let target = realHere.v;
    let src: DisplaySrc = "real";
    const paused = pauses.some((k) => k.at <= t && t < k.until!);
    if (paused && prev) { target = prev.v; src = "pause"; }
    else {
      const m = mappedTarget(keys, t);
      if (m) { target = m.v * (1 + noise * wobble(t)); src = m.src; }
    }
    let v = prev ? prev.v + clamp(target - prev.v, -prev.v * stepCap, prev.v * stepCap) : target;
    const ref = tail.length >= 24 ? tail[tail.length - 24] : undefined; // the point 24 hours earlier (tail ends at t - 1h)
    if (ref && ref.t === t - 24 * HOUR) v = clamp(v, ref.v * (1 - dayCap), ref.v * (1 + dayCap));
    v = clamp(v, MIN_LEVEL, MAX_LEVEL);
    const p: DPt = { t, v: Math.round(v * 1000) / 1000, src, seed: src === "real" && realHere.seed };
    out.push(p);
    tail.push(p);
    if (tail.length > 30) tail.shift();
  }
  return out;
}

/**
 * The first hour whose display could change when `before` becomes `after` — everything earlier stays exactly as users saw it.
 * A changed path node also re-draws the segment leading into it, so its previous node counts too. null = nothing changed.
 */
export function affectedFrom(before: Keyframe[], after: Keyframe[]): number | null {
  const sig = (k: Keyframe) => `${k.kind}|${k.at}|${k.until ?? ""}|${k.value ?? ""}|${k.ease}`;
  const bm = new Map(before.map((k) => [k.id, k]));
  const am = new Map(after.map((k) => [k.id, k]));
  const changed: Keyframe[] = [];
  for (const k of after) { const o = bm.get(k.id); if (!o || sig(o) !== sig(k)) { changed.push(k); if (o) changed.push(o); } }
  for (const k of before) if (!am.has(k.id)) changed.push(k);
  if (!changed.length) return null;
  const prevNode = (set: Keyframe[], at: number) => set.filter((k) => k.kind === "point" && k.at < at).sort((a, b) => b.at - a.at)[0]?.at ?? Infinity;
  let from = Infinity;
  for (const k of changed) from = Math.min(from, k.at, k.kind === "point" ? Math.min(prevNode(before, k.at), prevNode(after, k.at)) : Infinity);
  return from;
}

/** How many hours after a node/hold begins the user line is within 0.5 % of its value (null = not within 72 h — rate-capped or overridden). */
export function lagHours(display: DPt[], k: Keyframe): number | null {
  if (k.kind === "pause" || k.value === null) return null;
  for (let i = 0; i <= 72; i++) {
    const p = display.find((d) => d.t === k.at + i * HOUR);
    if (!p) return null;
    if (Math.abs(p.v / k.value - 1) <= 0.005) return i;
  }
  return null;
}

export const snap = snapHour;

/** Validate and normalise keyframes coming from the browser. Returns an error text or the clean list. */
export type KeyInput = Omit<Keyframe, "id"> & { id?: number };
export function validateKeys(raw: unknown, nowMs: number): { ok: true; keys: KeyInput[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: "The map is not in the expected shape." };
  if (raw.length > LIMITS.maxKeys) return { ok: false, error: `At most ${LIMITS.maxKeys} keyframes at a time — clear old ones first.` };
  const lo = nowMs - LIMITS.pastDays * 24 * HOUR, hi = nowMs + LIMITS.futureDays * 24 * HOUR;
  const out: KeyInput[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const kind = r.kind;
    if (kind !== "point" && kind !== "hold" && kind !== "pause") return { ok: false, error: "Unknown keyframe type." };
    const at = Number(r.at);
    if (!Number.isFinite(at)) return { ok: false, error: "A keyframe has no valid time." };
    const atS = snapHour(at);
    if (atS < lo || atS > hi) return { ok: false, error: `Keyframe times must lie between ${LIMITS.pastDays} days ago and ${LIMITS.futureDays} days ahead.` };
    let until: number | null = null;
    if (kind !== "point") {
      until = snapHour(Number(r.until));
      if (!Number.isFinite(until) || until <= atS) return { ok: false, error: "A hold or pause must end after it starts." };
      if (until - atS > LIMITS.maxRangeDays * 24 * HOUR) return { ok: false, error: `A hold or pause can last at most ${LIMITS.maxRangeDays} days.` };
    }
    let value: number | null = null;
    if (kind !== "pause") {
      value = Number(r.value);
      if (!Number.isFinite(value) || value < LIMITS.value[0] || value > LIMITS.value[1]) return { ok: false, error: `Index values must be between ${LIMITS.value[0]} and ${LIMITS.value[1]}.` };
      value = Math.round(value * 100) / 100;
    }
    const ease = r.ease === "linear" || r.ease === "step" ? r.ease : "smooth";
    const note = typeof r.note === "string" ? r.note.trim().slice(0, 160) || null : null;
    const id = Number(r.id);
    out.push({ id: Number.isInteger(id) && id > 0 ? id : undefined, kind, at: atS, until, value, ease, note });
  }
  const pts = out.filter((k) => k.kind === "point").map((k) => k.at);
  if (new Set(pts).size !== pts.length) return { ok: false, error: "Two path points sit on the same hour — move one." };
  return { ok: true, keys: out };
}
