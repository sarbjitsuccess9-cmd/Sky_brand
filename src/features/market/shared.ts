// Client-safe pieces of the Sky market chart: types, labels, candle bucketing, treemap layout, colour scale.
// (No "server-only" — the chart and heat-map client components import this.)

export const DISCLAIMER = "Sky Brand activity index — not a financial product, not investment advice. It cannot be bought, sold or traded.";
export const DISCLAIMER_SHORT = "Activity index · not a financial product · not investment advice";

export const METRICS = ["orders", "gmv", "signups", "searches", "visits"] as const;
export type Metric = (typeof METRICS)[number];
export const METRIC_LABEL: Record<Metric, string> = { orders: "Orders", gmv: "Sales value (GMV)", signups: "New sign-ups", searches: "Searches", visits: "Visits" };

export type SeriesKind = "index" | "category" | "state" | "type";
export const KIND_LABEL: Record<SeriesKind, string> = { index: "Overall index", category: "Categories", state: "States", type: "Members" };

/** Which metrics feed each kind of series (an overall index uses all five). */
export const KIND_METRICS: Record<SeriesKind, Metric[]> = {
  index: ["orders", "gmv", "signups", "searches", "visits"],
  category: ["orders", "gmv", "searches"],
  state: ["orders", "gmv"],
  type: ["signups", "visits", "orders"],
};

export type Panel = "customer" | "engine" | "seller" | "network" | "public";
export const PANELS: { key: Panel; label: string; flag: string }[] = [
  { key: "customer", label: "Customer account", flag: "market_chart_customer" },
  { key: "engine", label: "Business Engine", flag: "market_chart_engine" },
  { key: "seller", label: "Seller Hub", flag: "market_chart_seller" },
  { key: "network", label: "Network members", flag: "market_chart_network" },
  { key: "public", label: "Signed-out visitors (/market)", flag: "market_chart_public" },
];

/** One hourly point; `t` is the hour start as milliseconds of the platform clock (read with UTC getters). */
export type Pt = { t: number; v: number };
export type RawPt = Pt & { a: number; orders: number; gmv: number; signups: number; searches: number; visits: number; seed: boolean };
export type Tile = { series: string; kind: SeriesKind; label: string; value: number; chg24: number; chg7: number; size: number; orders7: number; gmv7: number };
export type TickerItem = { series: string; label: string; value: number; chg24: number };

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const parseNaive = (s: string) => Date.parse(`${s.replace(" ", "T").slice(0, 19)}Z`);
export const toNaive = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtDay = (ms: number) => `${new Date(ms).getUTCDate()} ${MON[new Date(ms).getUTCMonth()]}`;
export const fmtTime = (ms: number) => `${String(new Date(ms).getUTCHours()).padStart(2, "0")}:00`;
export const fmtStamp = (ms: number) => `${fmtDay(ms)}, ${fmtTime(ms)}`;
export const fmtLevel = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmtPct = (p: number) => {
  const r = Math.round(Math.abs(p) * 10) / 10;
  return `${r > 0 ? (p > 0 ? "+" : "−") : ""}${r.toFixed(1)}%`;
};
export const arrow = (p: number) => (p > 0.05 ? "▲" : p < -0.05 ? "▼" : "▬");
export const pctChange = (now: number, then: number) => (then > 0 ? (now / then - 1) * 100 : 0);

export type Range = "1D" | "7D" | "30D" | "ALL";
export const RANGES: { key: Range; label: string; ms: number }[] = [
  { key: "1D", label: "1D", ms: DAY }, { key: "7D", label: "7D", ms: 7 * DAY }, { key: "30D", label: "30D", ms: 30 * DAY }, { key: "ALL", label: "All", ms: Infinity },
];

export type Candle = { t: number; end: number; o: number; h: number; l: number; c: number };
/** Group hourly points into candles: open = previous candle's close, high/low = extremes of the hourly levels inside. */
export function candles(points: Pt[], stepMs: number): Candle[] {
  const out: Candle[] = [];
  let prevClose: number | null = null;
  for (const p of points) {
    const start = Math.floor(p.t / stepMs) * stepMs;
    const last = out[out.length - 1];
    if (last && last.t === start) {
      last.h = Math.max(last.h, p.v);
      last.l = Math.min(last.l, p.v);
      last.c = p.v;
    } else {
      const o = prevClose ?? p.v;
      out.push({ t: start, end: start + stepMs, o, h: Math.max(o, p.v), l: Math.min(o, p.v), c: p.v });
    }
    prevClose = p.v;
  }
  return out;
}
export const candleStep = (range: Range, spanMs: number) => (range === "1D" ? HOUR : range === "7D" ? 4 * HOUR : spanMs > 75 * DAY ? 7 * DAY : DAY);

/* ── colours (diverging pair + neutral; always paired with ▲/▼ and a signed number) ─────────── */
export const UP = "#12b76a";
export const DOWN = "#e5484d";
const mix = (a: [number, number, number], b: [number, number, number], t: number) => `rgb(${a.map((x, i) => Math.round(x + (b[i]! - x) * t)).join(",")})`;
const NEUTRAL: [number, number, number] = [233, 238, 247];
const GREEN: [number, number, number] = [7, 98, 60];
const RED: [number, number, number] = [161, 32, 26];
/** Heat-map tile colour for a % change: ±8 % is full strength. `light` tells whether text on it should be dark. */
export function heat(pct: number): { bg: string; fg: string; strong: boolean } {
  const i = Math.min(1, Math.abs(pct) / 8);
  if (Math.abs(pct) < 0.05) return { bg: "rgb(233,238,247)", fg: "#05070d", strong: false };
  const t = 0.18 + 0.82 * i;
  return { bg: mix(NEUTRAL, pct > 0 ? GREEN : RED, t), fg: t >= 0.62 ? "#ffffff" : "#05070d", strong: t >= 0.62 };
}

/* ── squarified treemap ─────────────────────────────────────────────────────────────────────── */
export type Rect = { x: number; y: number; w: number; h: number };
export function treemap<T extends { size: number }>(items: T[], box: Rect): (T & Rect)[] {
  const list = items.filter((i) => i.size > 0).sort((a, b) => b.size - a.size);
  const total = list.reduce((a, b) => a + b.size, 0);
  if (!list.length || total <= 0) return [];
  const scale = (box.w * box.h) / total;
  const nodes = list.map((i) => ({ item: i, area: i.size * scale }));
  const out: (T & Rect)[] = [];
  let { x, y, w, h } = box;
  let row: typeof nodes = [];
  const worst = (r: typeof nodes, side: number) => {
    const s = r.reduce((a, b) => a + b.area, 0);
    const mx = Math.max(...r.map((n) => n.area));
    const mn = Math.min(...r.map((n) => n.area));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  const flush = () => {
    const s = row.reduce((a, b) => a + b.area, 0);
    if (w >= h) {
      const rw = s / h;
      let yy = y;
      for (const n of row) { const hh = n.area / rw; out.push({ ...n.item, x, y: yy, w: rw, h: hh }); yy += hh; }
      x += rw; w -= rw;
    } else {
      const rh = s / w;
      let xx = x;
      for (const n of row) { const ww = n.area / rh; out.push({ ...n.item, x: xx, y, w: ww, h: rh }); xx += ww; }
      y += rh; h -= rh;
    }
    row = [];
  };
  for (const n of nodes) {
    const side = Math.min(w, h);
    if (row.length && worst([...row, n], side) > worst(row, side)) flush();
    row.push(n);
  }
  if (row.length) flush();
  return out;
}
