// Pure box maths for the editor: rotation, resize handles, snapping, alignment. All units are page points.
import type { El } from "../types";

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const centerOf = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export function rotatePt(p: Pt, c: Pt, degrees: number): Pt {
  const r = rad(degrees);
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

export function corners(b: Box & { rot: number }): Pt[] {
  const c = centerOf(b);
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ].map((p) => rotatePt(p, c, b.rot));
}

/** Axis-aligned bounding box of a (possibly rotated) element. */
export function aabb(b: Box & { rot: number }): Box {
  if (!b.rot) return { x: b.x, y: b.y, w: b.w, h: b.h };
  const cs = corners(b);
  const xs = cs.map((p) => p.x);
  const ys = cs.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function unionBox(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const bt = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: bt - y };
}

export const boxesIntersect = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const HSIGN: Record<Handle, [number, number]> = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
export const handleSign = (h: Handle) => HSIGN[h];

/** Local (unrotated, centre-origin) position of a handle. */
export const handlePos = (b: Box, h: Handle): Pt => ({ x: (HSIGN[h][0] * b.w) / 2, y: (HSIGN[h][1] * b.h) / 2 });

/**
 * Resize by dragging `handle` to page point `p`. The opposite side stays put (even when the box is rotated).
 * keepAspect only applies to corner handles. Returns the new x/y/w/h.
 */
export function resizeBox(start: Box & { rot: number }, handle: Handle, p: Pt, opts: { keepAspect?: boolean; min?: number; fromCenter?: boolean } = {}): Box {
  const min = opts.min ?? 8;
  const [sx, sy] = HSIGN[handle];
  const c0 = centerOf(start);
  const v = rotatePt(p, c0, -start.rot); // pointer in the element's own frame, relative to... (rotated about centre)
  const lx = v.x - c0.x;
  const ly = v.y - c0.y;
  let w = start.w;
  let h = start.h;
  let cx = 0; // new local centre offset
  let cy = 0;
  if (opts.fromCenter) {
    if (sx) w = Math.max(min, Math.abs(lx) * 2);
    if (sy) h = Math.max(min, Math.abs(ly) * 2);
  } else {
    if (sx) {
      const fx = (-sx * start.w) / 2;
      w = Math.max(min, (lx - fx) * sx);
      cx = (fx + (fx + sx * w)) / 2;
    }
    if (sy) {
      const fy = (-sy * start.h) / 2;
      h = Math.max(min, (ly - fy) * sy);
      cy = (fy + (fy + sy * h)) / 2;
    }
  }
  if (opts.keepAspect && sx && sy) {
    const ratio = start.w / start.h;
    const k = Math.max(w / start.w, h / start.h);
    w = Math.max(min, start.w * k);
    h = Math.max(min, w / ratio);
    if (!opts.fromCenter) {
      cx = (-sx * start.w) / 2 + (sx * w) / 2;
      cy = (-sy * start.h) / 2 + (sy * h) / 2;
    }
  }
  const wc = rotatePt({ x: c0.x + cx, y: c0.y + cy }, c0, start.rot);
  return { x: wc.x - w / 2, y: wc.y - h / 2, w, h };
}

/** Angle (degrees, 0 = pointing up) from the box centre to a page point. */
export function angleTo(b: Box, p: Pt): number {
  const c = centerOf(b);
  return deg(Math.atan2(p.x - c.x, -(p.y - c.y)));
}
export const normAngle = (a: number) => {
  let r = ((a + 180) % 360 + 360) % 360 - 180;
  if (r === -180) r = 180;
  return r;
};

// ---------- snapping ----------
export type Guides = { x: number[]; y: number[] };
export const NO_GUIDES: Guides = { x: [], y: [] };

function lines(boxes: Box[], page: { w: number; h: number }) {
  const xs = new Set<number>([0, page.w / 2, page.w]);
  const ys = new Set<number>([0, page.h / 2, page.h]);
  for (const b of boxes) {
    xs.add(b.x); xs.add(b.x + b.w / 2); xs.add(b.x + b.w);
    ys.add(b.y); ys.add(b.y + b.h / 2); ys.add(b.y + b.h);
  }
  return { xs: [...xs], ys: [...ys] };
}

function best(cands: number[], targets: number[], th: number): { d: number; at: number } | null {
  let out: { d: number; at: number } | null = null;
  for (const c of cands) for (const t of targets) {
    const d = t - c;
    if (Math.abs(d) <= th && (!out || Math.abs(d) < Math.abs(out.d))) out = { d, at: t };
  }
  return out;
}

/** Snap a moving box (its AABB) to the page edges/centre and to other elements. Returns the correction and the guide lines to draw. */
export function snapMove(moving: Box, others: Box[], page: { w: number; h: number }, th: number): { dx: number; dy: number; guides: Guides } {
  const { xs, ys } = lines(others, page);
  const bx = best([moving.x, moving.x + moving.w / 2, moving.x + moving.w], xs, th);
  const by = best([moving.y, moving.y + moving.h / 2, moving.y + moving.h], ys, th);
  return { dx: bx?.d ?? 0, dy: by?.d ?? 0, guides: { x: bx ? [bx.at] : [], y: by ? [by.at] : [] } };
}

/** Snap the edges being dragged by a resize handle (unrotated boxes only). */
export function snapResize(box: Box, handle: Handle, others: Box[], page: { w: number; h: number }, th: number): { box: Box; guides: Guides } {
  const [sx, sy] = HSIGN[handle];
  const { xs, ys } = lines(others, page);
  let { x, y, w, h } = box;
  const g: Guides = { x: [], y: [] };
  if (sx) {
    const edge = sx > 0 ? x + w : x;
    const s = best([edge], xs, th);
    if (s) {
      if (sx > 0) w += s.d; else { x += s.d; w -= s.d; }
      g.x.push(s.at);
    }
  }
  if (sy) {
    const edge = sy > 0 ? y + h : y;
    const s = best([edge], ys, th);
    if (s) {
      if (sy > 0) h += s.d; else { y += s.d; h -= s.d; }
      g.y.push(s.at);
    }
  }
  return { box: { x, y, w: Math.max(4, w), h: Math.max(4, h) }, guides: g };
}

// ---------- alignment ----------
export type AlignMode = "left" | "centerX" | "right" | "top" | "middle" | "bottom";
/** Align elements to each other (2+ selected) or to the page (1 selected). Returns id → new x/y. */
export function alignEls(els: El[], mode: AlignMode, page: { w: number; h: number }): Record<string, { x?: number; y?: number }> {
  const out: Record<string, { x?: number; y?: number }> = {};
  const boxes = els.map((e) => ({ e, a: aabb(e) }));
  const target = els.length > 1 ? unionBox(boxes.map((b) => b.a))! : { x: 0, y: 0, w: page.w, h: page.h };
  for (const { e, a } of boxes) {
    const dx = mode === "left" ? target.x - a.x : mode === "centerX" ? target.x + target.w / 2 - (a.x + a.w / 2) : mode === "right" ? target.x + target.w - (a.x + a.w) : 0;
    const dy = mode === "top" ? target.y - a.y : mode === "middle" ? target.y + target.h / 2 - (a.y + a.h / 2) : mode === "bottom" ? target.y + target.h - (a.y + a.h) : 0;
    out[e.id] = mode === "left" || mode === "centerX" || mode === "right" ? { x: round2(e.x + dx) } : { y: round2(e.y + dy) };
  }
  return out;
}

export function distributeEls(els: El[], axis: "x" | "y"): Record<string, { x?: number; y?: number }> {
  const out: Record<string, { x?: number; y?: number }> = {};
  if (els.length < 3) return out;
  const items = els.map((e) => ({ e, a: aabb(e) })).sort((p, q) => (axis === "x" ? p.a.x - q.a.x : p.a.y - q.a.y));
  const first = items[0]!.a;
  const last = items[items.length - 1]!.a;
  const total = items.reduce((s, i) => s + (axis === "x" ? i.a.w : i.a.h), 0);
  const span = axis === "x" ? last.x + last.w - first.x : last.y + last.h - first.y;
  const gap = (span - total) / (items.length - 1);
  let cursor = axis === "x" ? first.x : first.y;
  for (const { e, a } of items) {
    const delta = cursor - (axis === "x" ? a.x : a.y);
    out[e.id] = axis === "x" ? { x: round2(e.x + delta) } : { y: round2(e.y + delta) };
    cursor += (axis === "x" ? a.w : a.h) + gap;
  }
  return out;
}
