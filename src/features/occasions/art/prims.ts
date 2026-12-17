// Hand-drawn SVG building blocks for the occasion logos. Every function returns an SVG *string* (no React, no user input:
// colours are literal constants in motifs.ts or hex values validated by the admin action), so the same art renders in
// server pages, client islands and the PNG icon route (sharp).
//
// Anchors are noted per piece: "base" = (0,0) is the bottom centre, "mid" = the centre. Sizes are roughly 24-44 units tall;
// motifs.ts scales/rotates them into the wordmark box (329 x 100 units, see docs/modules/occasions.md for the ink map).
//
// Style rules (what keeps it from looking like stock clip-art): flat fills with one darker or lighter second tone, slightly
// irregular curves, round caps, a few hand-placed dots/ticks, never gradients-on-everything, never outlines of equal weight.

export type Ink = { ink: string; paper: string };
const r2 = (v: number) => Math.round(v * 100) / 100;
const rad = (d: number) => (d * Math.PI) / 180;

/** Place a piece: translate, rotate, scale. `cls` adds an animation class on an inner group so it never fights the transform. */
export function at(x: number, y: number, s: number, rot: number, inner: string, cls?: string, delay?: number): string {
  const t = `translate(${r2(x)} ${r2(y)})${rot ? ` rotate(${r2(rot)})` : ""}${s !== 1 ? ` scale(${r2(s)})` : ""}`;
  const body = cls ? `<g class="occ-a ${cls}"${delay ? ` style="--d:${delay}s"` : ""}>${inner}</g>` : inner;
  return `<g transform="${t}">${body}</g>`;
}

const pt = (x: number, y: number) => `${r2(x)},${r2(y)}`;

// ───────── light ─────────
/** base: a teardrop flame ~26 tall */
export const flame = (c = "#ff8a00", c2 = "#ffe08a") =>
  `<path d="M0,-26 C5,-18 9,-12 8.5,-5 C8,2 4,5 0,5 C-4,5 -8,2 -8.5,-5 C-9,-11 -4,-14 0,-26Z" fill="${c}"/><path d="M0,-12 C3,-8 4.5,-4 3,-0.5 C2,2 -2,2 -3,-0.5 C-4,-4 -1.5,-7 0,-12Z" fill="${c2}"/>`;

/** mid-top: a clay lamp (diya) with a lit wick, ~42 wide */
export const diya = (c = "#c2561a", flameCol = "#ffa21a") =>
  `<path d="M-17,0 C-16,9 -8,13 0,13 C8,13 16,9 17,0Z" fill="${c}"/><path d="M-17,0 Q0,-4.5 17,0 Q0,3 -17,0Z" fill="#e8843a"/><path d="M-17,0 C-21,-1 -24,-4 -25.5,-7.5 C-21,-6.5 -19,-4.5 -14,-3Z" fill="${c}"/><circle cx="-6" cy="6.5" r="1.3" fill="#ffd36b"/><circle cx="0" cy="8" r="1.3" fill="#ffd36b"/><circle cx="6" cy="6.5" r="1.3" fill="#ffd36b"/><g transform="translate(-22 -5) scale(.46)" class="occ-a occ-flick">${flame(flameCol, "#fff1b8")}</g>`;

/** four-point sparkle, ~2r wide */
export const spark = (r = 8, c = "#ffd24a") => `<path d="M0,${-r} Q${r2(r * 0.14)},${r2(-r * 0.14)} ${r},0 Q${r2(r * 0.14)},${r2(r * 0.14)} 0,${r} Q${r2(-r * 0.14)},${r2(r * 0.14)} ${-r},0 Q${r2(-r * 0.14)},${r2(-r * 0.14)} 0,${-r}Z" fill="${c}"/>`;

/** mid: crescent opening to the right, ~28 tall (+ optional star) */
export const crescent = (c = "#f4c542", star = true) =>
  `<path d="M0,-14 A14,14 0 1,0 0,14 A18,18 0 0,1 0,-14Z" fill="${c}"/>${star ? `<g transform="translate(13 -3) rotate(14)">${starN(5, 4.6, 1.9, c)}</g>` : ""}`;

/** n-point star around (0,0) */
export function starN(n: number, ro: number, ri: number, c: string, rot = -90): string {
  const p: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rad(rot + (i * 180) / n);
    const rr = i % 2 ? ri : ro;
    p.push(pt(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  return `<polygon points="${p.join(" ")}" fill="${c}"/>`;
}

/** mid: sun with rays, ~30 across */
export function sun(c = "#ffb000", c2 = "#ff7a00", rays = 12): string {
  let s = "";
  for (let i = 0; i < rays; i++) {
    const a = rad((360 / rays) * i);
    const l1 = 11.5, l2 = i % 2 ? 14.5 : 17;
    s += `<line x1="${r2(Math.cos(a) * l1)}" y1="${r2(Math.sin(a) * l1)}" x2="${r2(Math.cos(a) * l2)}" y2="${r2(Math.sin(a) * l2)}" stroke="${c2}" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  return `${s}<circle r="9" fill="${c}"/><circle r="9" fill="none" stroke="${c2}" stroke-width=".8" opacity=".5"/>`;
}

/** mid: half-sun rays fanning upward, ~44 wide */
export function halo(c = "#f2b01e"): string {
  let s = "";
  for (let i = -4; i <= 4; i++) {
    const a = rad(-90 + i * 18);
    const l1 = 9, l2 = i % 2 ? 15 : 19;
    s += `<line x1="${r2(Math.cos(a) * l1)}" y1="${r2(Math.sin(a) * l1)}" x2="${r2(Math.cos(a) * l2)}" y2="${r2(Math.sin(a) * l2)}" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>`;
  }
  return s;
}

// ───────── flowers & leaves ─────────
/** base: a five-petal lotus ~44 wide */
export function lotus(c = "#ff7fa8", c2 = "#ffd3e1", c3 = "#fff1f5"): string {
  const petal = (rot: number, fill: string, s = 1) => `<path transform="rotate(${rot}) scale(${s})" d="M0,0 C-6.5,-7 -6.5,-17 0,-25 C6.5,-17 6.5,-7 0,0Z" fill="${fill}"/>`;
  return `<path d="M-20,2 Q0,7 20,2" stroke="${c2}" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".8"/>${petal(-62, c2, 0.86)}${petal(62, c2, 0.86)}${petal(-34, c, 0.98)}${petal(34, c, 0.98)}${petal(0, c3, 1.04)}<path d="M0,-3 C-1.4,-9 -1,-15 0,-20" stroke="${c}" stroke-width=".9" fill="none" opacity=".55"/>`;
}

/** base: a single leaf ~28 tall */
export const leaf = (c = "#2f9e5b", vein = "#1c7a43") =>
  `<path d="M0,0 C-10,-6 -9.5,-20 0,-28 C9.5,-20 10,-6 0,0Z" fill="${c}"/><path d="M0,-1 C-.6,-9 -.2,-17 0,-24" stroke="${vein}" stroke-width=".9" fill="none" stroke-linecap="round"/>`;

/** mid: n-petal flower with a centre, radius ~r */
export function bloom(n: number, r: number, c: string, c2: string, center: string): string {
  let s = "";
  for (let i = 0; i < n; i++) s += `<ellipse cx="0" cy="${r2(-r * 0.62)}" rx="${r2(r * 0.34)}" ry="${r2(r * 0.46)}" fill="${i % 2 ? c2 : c}" transform="rotate(${r2((360 / n) * i)})"/>`;
  return `${s}<circle r="${r2(r * 0.22)}" fill="${center}"/>`;
}

/** mid: marigold rosette ~16 across */
export const marigold = (c = "#ff9d1c", c2 = "#ffc933") => `${bloom(12, 9, c, c2, "#c25e00")}<circle r="3.4" fill="none" stroke="#c25e00" stroke-width=".5" opacity=".5"/>`;

/** base: hibiscus ~22 across */
export function hibiscus(c = "#e8283a"): string {
  let s = "";
  for (let i = 0; i < 5; i++) s += `<path transform="rotate(${i * 72}) translate(0 -2)" d="M0,0 C-8,-3 -10.5,-13 -2.5,-15.5 C4,-16 8,-8 0,0Z" fill="${c}"/>`;
  return `${s}<path d="M0,0 C1,-6 3,-10 6,-13" stroke="#ffd36b" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="6" cy="-13.4" r="1.7" fill="#ffb300"/><circle cx="0" cy="0" r="2" fill="#7a0d18"/>`;
}

/** base: three-leaflet bilva leaf ~26 tall */
export const bilva = (c = "#2e9f63") => `<g>${leaf(c)}</g><g transform="rotate(-52) scale(.78)">${leaf("#3bb273")}</g><g transform="rotate(52) scale(.78)">${leaf("#3bb273")}</g>`;

/** base: mimosa sprig ~44 tall */
export function mimosa(): string {
  let s = `<path d="M0,0 C-4,-14 4,-28 -1,-44" stroke="#4f8f4a" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
  const sp: [number, number][] = [[-5, -34], [4, -30], [-7, -22], [5, -17], [-4, -9], [-1, -42]];
  for (const [x, y] of sp) {
    s += `<path d="M${x},${y + 6} L${x > 0 ? x - 5 : x + 5},${y + 10}" stroke="#6aa85f" stroke-width=".8"/>`;
    for (let i = 0; i < 6; i++) s += `<circle cx="${r2(x + Math.cos(i * 1.7) * 2.2)}" cy="${r2(y + Math.sin(i * 1.7) * 2.2)}" r="1.9" fill="${i % 2 ? "#ffc61a" : "#ffd84a"}"/>`;
  }
  return s;
}

/** base: carnation ~22 across with stem */
export function carnation(c = "#ff5d8f", c2 = "#ff9bb9"): string {
  let s = `<path d="M0,0 C1,8 -1,16 0,26" stroke="#3f9a5b" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M0,16 C6,12 9,13 11,10 C7,17 3,18 0,16Z" fill="#4fb06c"/>`;
  for (let i = 0; i < 9; i++) s += `<ellipse cx="0" cy="-6" rx="3.6" ry="6.6" fill="${i % 2 ? c2 : c}" transform="rotate(${i * 40 - 160})"/>`;
  return `${s}<circle cx="0" cy="0" r="3.8" fill="${c}"/><path d="M-3,-2 Q0,-5 3,-2" stroke="#fff" stroke-width=".7" fill="none" opacity=".6"/>`;
}

/** mid: pookalam (Onam floral carpet), ~36 across */
export function pookalam(): string {
  const ring = (n: number, rr: number, rx: number, ry: number, fill: string, off = 0) => {
    let s = "";
    for (let i = 0; i < n; i++) s += `<ellipse cx="0" cy="${-rr}" rx="${rx}" ry="${ry}" fill="${fill}" transform="rotate(${r2((360 / n) * i + off)})"/>`;
    return s;
  };
  return `<circle r="18" fill="#fff4d6" stroke="#e9a720" stroke-width=".8"/>${ring(16, 14, 2.4, 4.2, "#e8453c")}${ring(12, 9.6, 2.4, 3.6, "#ffb400", 15)}${ring(8, 5.6, 2, 3, "#f6f0e0", 0)}<circle r="2.6" fill="#e8453c"/>`;
}

// ───────── national ─────────
/** mid: Ashoka-style chakra, 24 spokes, ~26 across */
export function chakra(c = "#0b3a8c", w = 1.5): string {
  let s = "";
  for (let i = 0; i < 24; i++) {
    const a = rad(i * 15);
    s += `<line x1="${r2(Math.cos(a) * 2.4)}" y1="${r2(Math.sin(a) * 2.4)}" x2="${r2(Math.cos(a) * 10.6)}" y2="${r2(Math.sin(a) * 10.6)}" stroke="${c}" stroke-width="${i % 2 ? 0.7 : 0.95}" stroke-linecap="round"/>`;
    s += `<circle cx="${r2(Math.cos(a + rad(7.5)) * 11.6)}" cy="${r2(Math.sin(a + rad(7.5)) * 11.6)}" r=".55" fill="${c}"/>`;
  }
  return `<circle r="12.8" fill="none" stroke="${c}" stroke-width="${w}"/>${s}<circle r="2.5" fill="${c}"/>`;
}

/** Wavy three-band ribbon from x=0..w (saffron/white/green by default), band height h each */
export function tricolour(w: number, h = 3, amp = 1.6, cols: [string, string, string] = ["#ff9933", "#ffffff", "#138808"], edge = "#c9d3e6"): string {
  const band = (i: number, col: string) => {
    const y0 = i * h, y1 = (i + 1) * h;
    let top = "", bot = "";
    const steps = Math.max(4, Math.round(w / 12));
    for (let k = 0; k <= steps; k++) {
      const x = (w / steps) * k;
      const dy = Math.sin((k / steps) * Math.PI * 2.4) * amp;
      top += `${k ? "L" : "M"}${r2(x)},${r2(y0 + dy)}`;
    }
    for (let k = steps; k >= 0; k--) {
      const x = (w / steps) * k;
      const dy = Math.sin((k / steps) * Math.PI * 2.4) * amp;
      bot += `L${r2(x)},${r2(y1 + dy)}`;
    }
    return `<path d="${top}${bot}Z" fill="${col}"${i === 1 ? ` stroke="${edge}" stroke-width=".4"` : ""}/>`;
  };
  return band(0, cols[0]) + band(1, cols[1]) + band(2, cols[2]);
}

/** A string of pennants hanging in a sag from (0,0) to (w,0) */
export function bunting(w: number, sag: number, n: number, cols: string[], string = "#8a97b4"): string {
  const q = (t: number) => ({ x: 2 * (1 - t) * t * (w / 2) + t * t * w, y: 2 * (1 - t) * t * sag });
  let s = `<path d="M0,0 Q${r2(w / 2)},${r2(sag * 2)} ${w},0" stroke="${string}" stroke-width=".9" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / (n + 0.2);
    const p = q(t);
    const tilt = (t - 0.5) * 16;
    s += `<g transform="translate(${r2(p.x)} ${r2(p.y)}) rotate(${r2(tilt)})"><path d="M-4.6,-.4 L4.6,-.4 L0,10.5Z" fill="${cols[i % cols.length]}"${cols[i % cols.length] === "#ffffff" ? ' stroke="#c9d3e6" stroke-width=".5"' : ""}/></g>`;
  }
  return s;
}

/** A sagging string of warm bulbs from (0,0) to (w,0); bulbs twinkle */
export function lights(w: number, sag: number, n: number, cols: string[]): string {
  const q = (t: number) => ({ x: 2 * (1 - t) * t * (w / 2) + t * t * w, y: 2 * (1 - t) * t * sag });
  let s = `<path d="M0,0 Q${r2(w / 2)},${r2(sag * 2)} ${w},0" stroke="#3b4a66" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".75"/>`;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = q(t);
    const c = cols[i % cols.length];
    s += `<g transform="translate(${r2(p.x)} ${r2(p.y)})"><rect x="-1.1" y="0" width="2.2" height="2.4" rx=".5" fill="#3b4a66"/><g class="occ-a occ-twinkle" style="--d:${r2((i % 5) * 0.37)}s"><circle cy="5.2" r="3.1" fill="${c}" opacity=".28"/><ellipse cy="5.2" rx="1.9" ry="2.6" fill="${c}"/></g></g>`;
  }
  return s;
}

/** A garland of marigold rosettes along the same sag */
export function garland(w: number, sag: number, n: number, cols: [string, string][]): string {
  const q = (t: number) => ({ x: 2 * (1 - t) * t * (w / 2) + t * t * w, y: 2 * (1 - t) * t * sag });
  let s = `<path d="M0,0 Q${r2(w / 2)},${r2(sag * 2)} ${w},0" stroke="#3c8a4b" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const p = q((i + 0.5) / n);
    const [a, b] = cols[i % cols.length];
    s += `<g transform="translate(${r2(p.x)} ${r2(p.y)}) scale(.42)">${marigold(a, b)}</g>`;
  }
  return s;
}

// ───────── remembrance ─────────
/** base: ranges of mountains with snow and a small flag, ~60 wide */
export function mountains(c = "#5b6f94", c2 = "#3f5278", flag = true): string {
  return `<path d="M0,0 L16,-20 L24,-12 L38,-32 L60,0Z" fill="${c}" opacity=".55"/><path d="M12,0 L30,-17 L40,-10 L55,-26 L78,0Z" fill="${c2}"/><path d="M50.3,-20.3 L55,-26 L60,-21.5 L56,-19.5 L53,-22Z" fill="#fff" opacity=".85"/>${flag ? `<line x1="38" y1="-32" x2="38" y2="-44" stroke="#2b3550" stroke-width="1"/><path d="M38,-44 L47,-42 L38,-39.5Z" fill="#ff9933"/><path d="M38,-39.5 L47,-42 L45,-37.5 L38,-37Z" fill="#fff" stroke="#c9d3e6" stroke-width=".3"/><path d="M38,-37 L45,-37.5 L38,-34.5Z" fill="#138808"/>` : ""}`;
}

/** base: laurel branch curving to the right, ~44 long (mirror with scale(-1,1)) */
export function laurel(c = "#4f7a52", c2 = "#7ba37d"): string {
  let s = `<path d="M0,0 C14,-1 28,-8 40,-22" stroke="${c}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.7) / 7.4;
    const x = 40 * (3 * (1 - t) * (1 - t) * t * 0.35 + 3 * (1 - t) * t * t * 0.7 + t * t * t);
    const y = -22 * (3 * (1 - t) * t * t * 0.36 + t * t * t) - 0.4 * 3 * (1 - t) * (1 - t) * t;
    const ang = -10 - t * 46;
    s += `<g transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(ang - 40)}) scale(.46)">${leaf(c2, c)}</g><g transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(ang + 40)}) scale(.42)">${leaf(c, c2)}</g>`;
  }
  return s;
}

/** base: open book ~34 wide, ~22 tall */
export const book = (c = "#fff8e6", edge = "#b98a2c", ink = "#6b4b17") =>
  `<path d="M0,0 C-6,-3 -13,-3.5 -19,-2 L-19,-21 C-13,-22.5 -6,-22 0,-18.5Z" fill="${c}" stroke="${edge}" stroke-width="1"/><path d="M0,0 C6,-3 13,-3.5 19,-2 L19,-21 C13,-22.5 6,-22 0,-18.5Z" fill="${c}" stroke="${edge}" stroke-width="1"/><g stroke="${ink}" stroke-width=".7" opacity=".45" stroke-linecap="round"><path d="M-16,-16 C-12,-17 -7,-16.5 -3,-14.5"/><path d="M-16,-11.5 C-12,-12.5 -7,-12 -3,-10"/><path d="M16,-16 C12,-17 7,-16.5 3,-14.5"/><path d="M16,-11.5 C12,-12.5 7,-12 3,-10"/></g><path d="M-21,0.5 C-12,-1 -5,1.5 0,3 C5,1.5 12,-1 21,0.5" stroke="${edge}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;

/** base: a scroll with a quill, ~40 wide */
export const scroll = () =>
  `<path d="M-16,-20 C-16,-23 -10,-23 -10,-20 L-10,-2 C-10,1 -16,1 -16,-2Z" fill="#e8c77a"/><path d="M-12,-21 L14,-21 L14,-1 L-12,-1Z" fill="#fff6dd" stroke="#caa24f" stroke-width=".8"/><path d="M14,-21 C18,-21 18,-17 14,-17Z M14,-1 C18,-1 18,-5 14,-5Z" fill="#e8c77a"/><g stroke="#8a6a2a" stroke-width=".8" opacity=".55" stroke-linecap="round"><path d="M-8,-16 L10,-16"/><path d="M-8,-12 L10,-12"/><path d="M-8,-8 L6,-8"/></g><g transform="translate(10 -6) rotate(-48)"><path d="M0,0 C4,-6 12,-8 22,-8 C16,-4 8,-1 2,0Z" fill="#2f5db3"/><path d="M0,0 L-5,3" stroke="#333" stroke-width="1" stroke-linecap="round"/></g>`;

// ───────── festivals ─────────
/** mid: a kite with two quarters of colour and a bowed tail, ~28 x 44 */
export function kite(c1: string, c2: string, c3 = c1, c4 = c2, tail = true, tailCol = "#e8453c"): string {
  const T = "0,-22", R = "14,0", B = "0,18", L = "-14,0", C = "0,0";
  return `<polygon points="${T} ${R} ${C}" fill="${c1}"/><polygon points="${R} ${B} ${C}" fill="${c2}"/><polygon points="${B} ${L} ${C}" fill="${c3}"/><polygon points="${L} ${T} ${C}" fill="${c4}"/><path d="M0,-22 L0,18 M-14,0 L14,0" stroke="#fff" stroke-width=".7" opacity=".6"/>${tail ? `<path d="M0,18 C-5,24 5,30 0,36 C-4,41 4,46 0,52" stroke="${tailCol}" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M-2.6,27 L2.6,27 L0,31Z M-2.6,41 L2.6,41 L0,45Z" fill="${tailCol}"/>` : ""}`;
}

/** base: balloon ~22 wide, 40 tall including string */
export const balloon = (c: string, hi = "#ffffff") =>
  `<path d="M0,0 C-3,10 4,16 0,26 C-1,30 -2,32 0,38" stroke="#7c879f" stroke-width=".8" fill="none" opacity=".8" transform="translate(0 0)"/><path d="M0,0 C-11,-4 -13,-20 -4,-27 C2,-31 10,-27 11,-18 C12,-9 5,-3 0,0Z" fill="${c}" transform="translate(0 0)"/><path d="M-1.6,0 L1.6,0 L0,2.6Z" fill="${c}"/><ellipse cx="-4.4" cy="-19" rx="2" ry="3.6" fill="${hi}" opacity=".5" transform="rotate(18 -4.4 -19)"/>`;

/** base: clay pot of Pongal with foam and canes, ~40 wide */
export function pongalPot(): string {
  return `<path d="M-14,0 C-16,-14 -10,-30 -8,-36" stroke="#5bb04a" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M13,0 C15,-14 11,-30 9,-37" stroke="#4aa13c" stroke-width="2.2" stroke-linecap="round" fill="none"/><g stroke="#2f7d2a" stroke-width="1" stroke-linecap="round"><path d="M-14.6,-12 l3,0.6 M-14.5,-22 l3,0.4 M13.6,-14 l-3,.6 M13.9,-25 l-3,.3"/></g><path d="M-12,0 C-15,-8 -11,-16 -7,-18 L7,-18 C11,-16 15,-8 12,0Z" fill="#c4572a"/><path d="M-13.5,-8 Q0,-5 13.5,-8" stroke="#fff6e0" stroke-width="1.6" fill="none"/><g fill="#fff6e0"><circle cx="-5" cy="-3" r="1"/><circle cx="0" cy="-2" r="1"/><circle cx="5" cy="-3" r="1"/></g><g fill="#fffdf6"><circle cx="-6" cy="-21" r="4.2"/><circle cx="-1" cy="-24" r="4.8"/><circle cx="5" cy="-21.5" r="4.2"/><circle cx="9" cy="-24" r="2.6"/></g><path d="M-7,-17.5 L7,-17.5" stroke="#8c3814" stroke-width="1.6"/>`;
}

/** base: a wheat stalk ~42 tall, golden */
export function wheat(c = "#e3a419", c2 = "#f4c64a"): string {
  let s = `<path d="M0,0 C2,-14 1,-28 0,-40" stroke="#b8860b" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  for (let k = 0; k < 6; k++) {
    const y = -16 - k * 4.2;
    s += `<ellipse cx="-3" cy="${y}" rx="1.7" ry="3.4" fill="${k % 2 ? c2 : c}" transform="rotate(-32 -3 ${y})"/><ellipse cx="3" cy="${y - 1.5}" rx="1.7" ry="3.4" fill="${k % 2 ? c : c2}" transform="rotate(32 3 ${y - 1.5})"/>`;
  }
  return `${s}<ellipse cx="0" cy="-42" rx="1.5" ry="3.4" fill="${c}"/>`;
}

/** mid: a dhol (barrel drum), ~30 wide */
export const dhol = () =>
  `<path d="M-9,-9 C-15,-3 -15,5 -9,11 L9,11 C15,5 15,-3 9,-9Z" fill="#b8531d"/><ellipse cx="-9.5" cy="1" rx="3" ry="10" fill="#f1d9a8" stroke="#8c3814" stroke-width="1"/><ellipse cx="9.5" cy="1" rx="3" ry="10" fill="#f1d9a8" stroke="#8c3814" stroke-width="1"/><path d="M-9,-8 L-5,10 L-1,-8 L3,10 L7,-8 L9,0" stroke="#ffd36b" stroke-width="1" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;

/** base: powder-colour puff (soft, no gradient): three nested discs */
export const puff = (c: string, r = 14) => `<circle r="${r}" fill="${c}" opacity=".16"/><circle r="${r2(r * 0.72)}" fill="${c}" opacity=".26"/><circle r="${r2(r * 0.42)}" fill="${c}" opacity=".5"/>`;

/** mid: firework burst, rays with dots */
export function burst(cols: string[], n = 10, r1 = 5, r2l = 13): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = rad((360 / n) * i + 8);
    const c = cols[i % cols.length];
    const rr = i % 2 ? r2l - 3 : r2l;
    s += `<line x1="${r2(Math.cos(a) * r1)}" y1="${r2(Math.sin(a) * r1)}" x2="${r2(Math.cos(a) * rr)}" y2="${r2(Math.sin(a) * rr)}" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/><circle cx="${r2(Math.cos(a) * (rr + 3))}" cy="${r2(Math.sin(a) * (rr + 3))}" r="1.3" fill="${c}"/>`;
  }
  return s;
}

/** base: small fir tree with star and baubles, ~28 tall */
export const tree = () =>
  `<rect x="-2" y="-2" width="4" height="5" rx=".8" fill="#6b4a2b"/><path d="M0,-30 L11,-17 L5,-17 L14,-6 L-14,-6 L-5,-17 L-11,-17Z" fill="#1f8a52"/><path d="M0,-30 L-11,-17 L-5,-17 L-14,-6 L-4,-6 L-1,-24Z" fill="#17703f" opacity=".55"/><g transform="translate(0 -31)">${starN(5, 4.2, 1.8, "#ffc933")}</g><circle cx="-4" cy="-11" r="1.7" fill="#e5303f"/><circle cx="5" cy="-9.5" r="1.7" fill="#ffc933"/><circle cx="1" cy="-18" r="1.5" fill="#e5303f"/><circle cx="-6" cy="-6.5" r="1.4" fill="#ffc933"/>`;

/** base: holly sprig with berries, ~22 wide */
export function holly(): string {
  const lf = (rot: number) =>
    `<g transform="rotate(${rot})"><path d="M0,0 C-3,-3 -6,-3 -7,-6 C-4,-6 -4,-9 -7,-11 C-3,-11 -2,-14 -4,-17 C0,-15 1,-17 0,-21 C1,-17 3,-15 5,-16 C3,-13 4,-11 7,-11 C4,-9 5,-6 7,-6 C4,-3 3,-3 0,0Z" fill="#1e7a45"/><path d="M0,-1 L0,-19" stroke="#145a31" stroke-width=".7"/></g>`;
  return `${lf(-48)}${lf(48)}${lf(0)}<circle cx="-2" cy="-3" r="2.6" fill="#d8232f"/><circle cx="2.6" cy="-2.2" r="2.6" fill="#e5303f"/><circle cx="0.4" cy="-6" r="2.4" fill="#c11a27"/><circle cx="-2.6" cy="-3.8" r=".7" fill="#fff" opacity=".7"/>`;
}

/** mid: snowflake, r ~8 */
export function snowflake(c = "#9fd3ff"): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += `<g transform="rotate(${i * 60})"><line x1="0" y1="0" x2="0" y2="-8" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/><path d="M0,-4.6 L-2.1,-6.7 M0,-4.6 L2.1,-6.7" stroke="${c}" stroke-width=".9" stroke-linecap="round"/></g>`;
  return s;
}

/** mid: karwa chauth sieve (chalni) ~24 across, with tiny mesh */
export function sieve(c = "#b0183a", gold = "#f2b01e"): string {
  let s = "";
  for (let y = -8; y <= 8; y += 4) for (let x = -8; x <= 8; x += 4) if (x * x + y * y < 90) s += `<circle cx="${x}" cy="${y}" r=".9" fill="${gold}" opacity=".9"/>`;
  return `<circle r="11.5" fill="#fff3d8" opacity=".85"/><circle r="11.5" fill="none" stroke="${c}" stroke-width="2.2"/><circle r="9.6" fill="none" stroke="${gold}" stroke-width=".8"/>${s}`;
}

/** mid: full moon with a few craters */
export const moon = (c = "#fff1b8", sh = "#f1d77a") => `<circle r="11" fill="${c}"/><circle cx="-3.5" cy="-2.5" r="2.6" fill="${sh}" opacity=".6"/><circle cx="3.5" cy="3.5" r="1.8" fill="${sh}" opacity=".55"/><circle cx="3" cy="-5" r="1.3" fill="${sh}" opacity=".5"/>`;

/** base: peacock feather ~44 tall */
export const peacock = () =>
  `<path d="M0,0 C-3,-14 3,-26 0,-36" stroke="#2d7a5b" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M0,-18 C-5,-24 -6,-30 -4,-35 M0,-18 C5,-24 6,-30 4,-35" stroke="#3f9c78" stroke-width=".7" fill="none" opacity=".7"/><ellipse cx="0" cy="-36" rx="8.6" ry="12" fill="#1f8a6b"/><ellipse cx="0" cy="-36" rx="6.2" ry="9.2" fill="#d4a21a"/><ellipse cx="0" cy="-36" rx="5" ry="7.6" fill="#1c5fc0"/><ellipse cx="0" cy="-37" rx="2.7" ry="4.4" fill="#0c2e73"/><ellipse cx="0" cy="-37.5" rx="1" ry="1.6" fill="#6cc9ff"/>`;

/** mid: bansuri (flute) ~40 long, horizontal */
export const flute = () =>
  `<rect x="-20" y="-1.8" width="40" height="3.6" rx="1.8" fill="#c78a2d"/><g fill="#6b3f12"><circle cx="-6" cy="0" r=".9"/><circle cx="-1" cy="0" r=".9"/><circle cx="4" cy="0" r=".9"/><circle cx="9" cy="0" r=".9"/><ellipse cx="-13" cy="0" rx="1.2" ry="1"/></g><rect x="-20" y="-1.8" width="40" height="1.2" rx=".6" fill="#f0c56a" opacity=".7"/>`;

/** base: a matka (dahi-handi pot) hanging on a rope, ~22 wide */
export const matka = () =>
  `<path d="M0,-24 L0,-14" stroke="#8a6a2a" stroke-width="1.4"/><path d="M-7,-14 L0,-18 L7,-14" stroke="#8a6a2a" stroke-width="1" fill="none"/><path d="M-6,-14 C-13,-12 -12,-1 -6,3 C-3,5 3,5 6,3 C12,-1 13,-12 6,-14Z" fill="#c4572a"/><path d="M-6,-14 L6,-14" stroke="#8c3814" stroke-width="2"/><path d="M-11.5,-7 Q0,-4 11.5,-7" stroke="#ffd36b" stroke-width="1.4" fill="none"/><g fill="#fff4cc"><circle cx="-4" cy="-1.2" r=".9"/><circle cx="0" cy="0" r=".9"/><circle cx="4" cy="-1.2" r=".9"/></g>`;

/** base: a gudi — pole, silk cloth, neem+flower garland and a copper cup on top, ~44 tall */
export const gudi = () =>
  `<line x1="0" y1="0" x2="0" y2="-40" stroke="#8a5a2b" stroke-width="2" stroke-linecap="round"/><path d="M0,-37 C8,-40 14,-36 20,-39 L17,-33 L21,-28 C14,-31 8,-27 0,-30Z" fill="#ff8a1c"/><path d="M0,-37 C8,-40 14,-36 20,-39 M0,-30 C8,-27 14,-31 21,-28" stroke="#ffd24a" stroke-width="1.2" fill="none"/><path d="M-1,-30 C-7,-27 -9,-21 -6,-15 M1,-30 C7,-27 9,-21 6,-15" stroke="#3f9a5b" stroke-width="1.4" fill="none" stroke-linecap="round"/><g fill="#ffb400"><circle cx="-6.2" cy="-22" r="1.5"/><circle cx="6.2" cy="-22" r="1.5"/><circle cx="-5.2" cy="-17" r="1.5"/><circle cx="5.2" cy="-17" r="1.5"/></g><path d="M-4.5,-42 L4.5,-42 L3,-47 L-3,-47Z" fill="#b8651e" transform="translate(0 4)"/><path d="M-5.5,-39 L5.5,-39" stroke="#e0903a" stroke-width="1.6"/>`;

/** base: skyline of a mosque (two minarets and domes), ~66 wide */
export function mosque(c = "#1f6a5a"): string {
  const minaret = (x: number) => `<path d="M${x - 2.2},0 L${x - 2.2},-28 L${x - 3.2},-28 L${x},-36 L${x + 3.2},-28 L${x + 2.2},-28 L${x + 2.2},0Z" fill="${c}"/><rect x="${x - 3.4}" y="-22" width="6.8" height="1.8" fill="${c}"/><path d="M${x},-36 L${x},-40" stroke="${c}" stroke-width=".8"/>`;
  return `${minaret(4)}${minaret(62)}<path d="M14,0 L14,-10 C14,-22 22,-26 33,-26 C44,-26 52,-22 52,-10 L52,0Z" fill="${c}"/><path d="M33,-26 L33,-33" stroke="${c}" stroke-width="1"/><g transform="translate(33 -36) scale(.45)">${crescent("#f2c14e", false)}</g><path d="M8,0 L8,-8 C8,-14 12,-15 15,-14 L15,0Z M50,0 L50,-8 C50,-14 54,-15 57,-14 L57,0Z" fill="${c}" opacity=".85"/>`;
}

/** base: a hanging fanoos lantern, ~16 wide, 34 tall incl. cord */
export const lantern = (c = "#d4a21a", glow = "#ffd36b") =>
  `<path d="M0,-34 L0,-24" stroke="#8a6a2a" stroke-width="1"/><path d="M-4,-24 L4,-24 L3,-27 L-3,-27Z" fill="${c}"/><path d="M-4,-24 C-10,-17 -10,-7 -5,-2 L5,-2 C10,-7 10,-17 4,-24Z" fill="${c}"/><path d="M-3,-23 C-7,-17 -7,-8 -3,-3 L3,-3 C7,-8 7,-17 3,-23Z" fill="${glow}" opacity=".85"/><path d="M0,-23 L0,-3 M-4.2,-20 L-4.2,-5 M4.2,-20 L4.2,-5" stroke="${c}" stroke-width=".7"/><path d="M-5,-2 L5,-2 L3,2 L-3,2Z" fill="${c}"/>`;

/** mid: rakhi — jewelled medallion with two twisted threads running out left and right */
export function rakhi(len = 60): string {
  let petals = "";
  for (let i = 0; i < 10; i++) petals += `<circle cx="${r2(Math.cos(rad(i * 36)) * 8.4)}" cy="${r2(Math.sin(rad(i * 36)) * 8.4)}" r="1.5" fill="${i % 2 ? "#ffd36b" : "#fff"}"/>`;
  const thread = (dir: number) => `<path d="M${dir * 10},0 C${dir * (len * 0.35)},${dir * 3} ${dir * (len * 0.65)},-${3 * dir * dir} ${dir * len},1" stroke="#d6213a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M${dir * 10},0 C${dir * (len * 0.35)},${dir * 3} ${dir * (len * 0.65)},-${3 * dir * dir} ${dir * len},1" stroke="#ffd36b" stroke-width="1" fill="none" stroke-dasharray="2.2 3" stroke-linecap="round"/>`;
  return `${thread(-1)}${thread(1)}<circle r="10.5" fill="#d6213a"/><circle r="10.5" fill="none" stroke="#ffd36b" stroke-width="1.3"/>${petals}<circle r="4.6" fill="#ffd36b"/><circle r="2.6" fill="#2a8c6a"/><circle cx="-.8" cy="-.8" r=".8" fill="#fff" opacity=".8"/>`;
}

/** base: a modak (sweet dumpling), ~20 wide */
export const modak = () =>
  `<path d="M0,-15 C4,-13 8,-9 10,-3 C11,3 6,7.5 0,7.5 C-6,7.5 -11,3 -10,-3 C-8,-9 -4,-13 0,-15Z" fill="#f4cf6c"/><path d="M0,-15 C-1,-8 -3,0 -4,7 M0,-15 C1,-8 3,0 4,7 M0,-15 C-4,-8 -8,-2 -9.5,3 M0,-15 C4,-8 8,-2 9.5,3" stroke="#c9952a" stroke-width=".8" fill="none" opacity=".7"/><path d="M0,-15 C-1,-18 1,-19 1.4,-21" stroke="#c9952a" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;

/** mid: a ribbon of a repeating band (kasavu, lal-paar, braid) from x=0..w, height h */
export function band(kind: "kasavu" | "lalpaar" | "braid" | "dots", w: number, h = 5, cols: string[] = []): string {
  if (kind === "kasavu")
    return `<rect width="${w}" height="${h}" rx="1" fill="#fbf3dc"/><rect y="0" width="${w}" height="1.2" fill="#d4a21a"/><rect y="${h - 1.2}" width="${w}" height="1.2" fill="#d4a21a"/>${Array.from({ length: Math.floor(w / 9) }, (_, i) => `<path d="M${i * 9 + 4.5},${h / 2 - 1.6} l1.6,1.6 l-1.6,1.6 l-1.6,-1.6Z" fill="#d4a21a"/>`).join("")}`;
  if (kind === "lalpaar")
    return `<rect width="${w}" height="${h}" fill="#fffaf0"/><rect y="0" width="${w}" height="${h * 0.46}" fill="#c4161c"/><rect y="${h * 0.58}" width="${w}" height="1" fill="#c4161c"/><rect y="${h * 0.84}" width="${w}" height=".8" fill="#c4161c"/>`;
  if (kind === "dots") return Array.from({ length: Math.floor(w / 6) }, (_, i) => `<circle cx="${i * 6 + 3}" cy="${h / 2}" r="1.5" fill="${cols[i % cols.length] ?? "#fff"}"/>`).join("");
  // braid: three interleaved strands
  let s = "";
  cols.forEach((c, k) => {
    let d = "";
    for (let x = 0; x <= w; x += 3) d += `${x ? "L" : "M"}${x},${r2(h / 2 + Math.sin(x / 5 + (k * Math.PI * 2) / 3) * (h / 2 - 0.6))}`;
    s += `<path d="${d}" stroke="${c}" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return s;
}

// ───────── people & things ─────────
/** mid: round spectacles on a hyphen, ~34 wide */
export const spectacles = (c = "#1d2a44") =>
  `<circle cx="-9" cy="0" r="6.4" fill="#fff" fill-opacity=".25" stroke="${c}" stroke-width="1.3"/><circle cx="9" cy="0" r="6.4" fill="#fff" fill-opacity=".25" stroke="${c}" stroke-width="1.3"/><path d="M-2.6,-1 Q0,-3 2.6,-1" stroke="${c}" stroke-width="1.2" fill="none"/><path d="M-15.4,-1 L-19,-3 M15.4,-1 L19,-3" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/><path d="M-12,-3 Q-10,-4.5 -7,-4" stroke="#fff" stroke-width=".8" fill="none" opacity=".8"/>`;

/** mid: a charkha-style spinning wheel ~26 */
export function charkha(c = "#a8702a"): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += `<line x1="0" y1="0" x2="${r2(Math.cos(rad(i * 45)) * 10)}" y2="${r2(Math.sin(rad(i * 45)) * 10)}" stroke="${c}" stroke-width=".9"/>`;
  return `<circle r="11" fill="none" stroke="${c}" stroke-width="1.6"/>${s}<circle r="1.8" fill="${c}"/><path d="M0,11 L-5,17 M0,11 L5,17" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/><path d="M11,0 C18,-2 22,-1 28,-4" stroke="#fff" stroke-width=".9" fill="none" stroke-dasharray="1.5 1.5"/>`;
}

/** mid: bow and arrow pointing right, ~40 wide */
export const bowArrow = (c = "#6b3f12", head = "#b9c2d8") =>
  `<path d="M-6,-19 C14,-11 14,11 -6,19" stroke="${c}" stroke-width="2.1" fill="none" stroke-linecap="round"/><path d="M-6,-19 L-6,19" stroke="#8a97b4" stroke-width=".7"/><path d="M-14,0 L22,0" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/><path d="M22,0 L17,-3 L18,0 L17,3Z" fill="${head}"/><path d="M-14,0 L-18,-3.4 M-12,0 L-16,-3.4 M-14,0 L-18,3.4 M-12,0 L-16,3.4" stroke="#e8453c" stroke-width="1" stroke-linecap="round"/>`;

/** mid: dandiya sticks crossed, ~34 */
export const dandiya = () =>
  [-26, 26]
    .map(
      (a) =>
        `<g transform="rotate(${a})"><rect x="-1.9" y="-17" width="3.8" height="34" rx="1.9" fill="#d9a441"/><rect x="-2" y="-12" width="4" height="3" fill="#e5306f"/><rect x="-2" y="-2" width="4" height="3" fill="#1d9bd6"/><rect x="-2" y="8" width="4" height="3" fill="#e5306f"/><path d="M0,17 l-2,5 M0,17 l2,5" stroke="#e5306f" stroke-width="1" stroke-linecap="round"/></g>`,
    )
    .join("");

/** base: a pencil lying horizontally, ~44 long, tip to the right */
export const pencil = () =>
  `<rect x="-22" y="-3" width="5" height="6" rx="1" fill="#f19ab0"/><rect x="-17" y="-3" width="3.4" height="6" fill="#b9c2d8"/><rect x="-13.6" y="-3" width="26" height="6" fill="#f6c32e"/><rect x="-13.6" y="-3" width="26" height="1.8" fill="#fbe27a"/><path d="M12.4,-3 L22,0 L12.4,3Z" fill="#e8c9a0"/><path d="M19,-1 L22,0 L19,1Z" fill="#333"/>`;

/** base: a small apple */
export const apple = () =>
  `<path d="M0,-9 C-5,-12 -11,-8 -10,-1 C-9,5 -4,9 0,7 C4,9 9,5 10,-1 C11,-8 5,-12 0,-9Z" fill="#d8232f"/><path d="M0,-9 C0,-12 1,-14 3,-15" stroke="#5a3a1a" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M2,-12 C5,-15 9,-14 9,-14 C8,-11 5,-10 2,-12Z" fill="#3f9a5b"/><ellipse cx="-4.5" cy="-4" rx="1.6" ry="2.8" fill="#fff" opacity=".35" transform="rotate(20 -4.5 -4)"/>`;

/** mid: seated meditation silhouette ~34 wide */
export const yoga = (c = "#0f5ea8") =>
  `<circle cx="0" cy="-22" r="4.6" fill="${c}"/><path d="M-6,-16 C-3,-18 3,-18 6,-16 L8,-5 L-8,-5Z" fill="${c}"/><path d="M-6,-14 C-12,-9 -15,-5 -17,-1 M6,-14 C12,-9 15,-5 17,-1" stroke="${c}" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M-19,1 C-14,-7 14,-7 19,1 C13,6 -13,6 -19,1Z" fill="${c}"/><circle cx="-17.6" cy="-0.6" r="1.8" fill="${c}"/><circle cx="17.6" cy="-0.6" r="1.8" fill="${c}"/>`;

/** mid: a little globe ~26 across */
export const globe = (o = "#2a8fd6", l = "#3fae5a") =>
  `<circle r="12.5" fill="${o}"/><path d="M-9,-6 C-6,-10 -1,-9 0,-6 C1,-3 -3,-2 -3,1 C-3,4 -8,4 -9,0Z" fill="${l}"/><path d="M3,-8 C7,-9 10,-6 9,-2 C8,1 4,0 3,-3Z" fill="${l}"/><path d="M1,4 C4,3 8,5 7,8 C5,11 1,10 1,4Z" fill="${l}"/><circle r="12.5" fill="none" stroke="#0e4f86" stroke-width=".8" opacity=".5"/><path d="M-6,-8 C-9,-4 -9,0 -7,3" stroke="#fff" stroke-width="1.2" fill="none" opacity=".35" stroke-linecap="round"/>`;

/** base: a young sapling ~26 tall */
export const sapling = () =>
  `<path d="M0,0 C1,-6 0,-11 0,-15" stroke="#6b4a2b" stroke-width="1.8" fill="none" stroke-linecap="round"/><g transform="translate(0 -14) rotate(-42)">${leaf("#3fae5a", "#1e7a45")}</g><g transform="translate(0 -14) rotate(38) scale(.9)">${leaf("#58c070", "#1e7a45")}</g><g transform="translate(0 -9) rotate(-82) scale(.6)">${leaf("#2f9e5b", "#1e7a45")}</g><path d="M-6,1 Q0,3.4 6,1" stroke="#6b4a2b" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;

/** mid: three interlocked rings, ~34 wide */
export const rings = (cols: [string, string, string] = ["#ff9933", "#0b3a8c", "#138808"]) =>
  `<circle cx="-10" cy="0" r="8" fill="none" stroke="${cols[0]}" stroke-width="2.2"/><circle cx="0" cy="0" r="8" fill="none" stroke="${cols[1]}" stroke-width="2.2"/><circle cx="10" cy="0" r="8" fill="none" stroke="${cols[2]}" stroke-width="2.2"/>`;

/** mid: a small tricolour pennant on a pole, ~26 tall */
export const pennant = (cols: [string, string, string] = ["#ff9933", "#ffffff", "#138808"]) =>
  `<line x1="0" y1="2" x2="0" y2="-24" stroke="#5a6580" stroke-width="1.2" stroke-linecap="round"/><path d="M0,-24 C6,-26 10,-22 16,-24 L16,-19 C10,-17 6,-21 0,-19Z" fill="${cols[0]}"/><path d="M0,-19 C6,-21 10,-17 16,-19 L16,-14.5 C10,-12.5 6,-16.5 0,-14.5Z" fill="${cols[1]}" stroke="#c9d3e6" stroke-width=".4"/><path d="M0,-14.5 C6,-16.5 10,-12.5 16,-14.5 L16,-10 C10,-8 6,-12 0,-10Z" fill="${cols[2]}"/><circle cx="0" cy="-25" r="1.3" fill="#5a6580"/>`;

/** n tiny curly "pop" streamers / confetti scatter; deterministic */
export function confetti(w: number, h: number, n: number, cols: string[]): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    const x = ((i * 53) % 100) / 100 * w, y = ((i * 37 + 11) % 100) / 100 * h;
    const c = cols[i % cols.length];
    s += i % 3 === 0 ? `<circle cx="${r2(x)}" cy="${r2(y)}" r="1.5" fill="${c}"/>` : i % 3 === 1 ? `<rect x="${r2(x)}" y="${r2(y)}" width="3.6" height="1.6" rx=".6" fill="${c}" transform="rotate(${(i * 47) % 180} ${r2(x)} ${r2(y)})"/>` : `<path d="M${r2(x)},${r2(y)} q2,-3 4,0 t4,0" stroke="${c}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
  }
  return s;
}

/** mid: a small hand-drawn five point star with a ribbon tail (Parakram / salute badge) */
export const badgeStar = (c = "#f2b01e", ring = "#0b3a8c") => `<circle r="12" fill="${ring}"/>${starN(5, 8.2, 3.4, c)}<circle r="12" fill="none" stroke="${c}" stroke-width=".8" opacity=".7"/>`;

/** mid: a mourning ribbon bow (loop and two tails), restrained */
export const mourningRibbon = (c = "#1c2437") =>
  `<path d="M0,0 C-7,-6 -12,-3 -10,1 C-8,4 -3,2 0,0Z" fill="${c}"/><path d="M0,0 C7,-6 12,-3 10,1 C8,4 3,2 0,0Z" fill="${c}"/><path d="M-1,1 L-5,12 L-2,10 L0,13Z" fill="${c}"/><path d="M1,1 L5,12 L2,10 L0,13Z" fill="${c}"/><circle r="1.8" fill="${c}"/>`;
