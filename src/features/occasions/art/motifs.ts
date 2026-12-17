// The occasion logo variants. Each motif = how the Sky-brand wordmark is gently themed for a day (the way brands dress their
// marks for a season), never replacing it: a wordmark colour theme + a layer of hand-drawn art laid over the wordmark box.
//
// Coordinates: the wordmark box is 329 x 100 units (font-size 100 → 3.29em x 1em). Ink map of the script lettering:
//   S      x -2..82,  y -13..95 (big swash)         k  top at (105,22)           y  tail to (120,92)
//   hyphen x 157..185, y 57                         b-r-a-n-d  x 190..337, x-height top y 50, baseline 73, ascenders (b, d) to y 35
// Free zones used below: SHELF (x 215..300, standing on y=48, above the lowercase letters), TOP (x 125..335, y < 28), UNDERLINE
// (x 150..335, y 80..100), k-slot (118,14), hyphen-slot (171,57), S-corners.
// To add a motif: add a function here, give it a theme (optional) and a `hero` (used for the app-icon badge), register it in MOTIFS.

import * as P from "./prims";
import { at } from "./prims";

export type Ctx = { dark: boolean; year: number };
export type Seg = [string, string];
export type Theme = { s?: Seg; k?: Seg; b?: string };
export type MotifTone = "festive" | "solemn" | "calm";
export type Motif = { key: string; label: string; tone: MotifTone; theme?: Theme; art: (c: Ctx) => string; hero: (c: Ctx) => string };

const SAF = "#ff9933", GRN = "#138808", NAVY = "#0b3a8c";
const ink = (c: Ctx) => (c.dark ? "#dfe8fb" : "#1c2a4a");
const soft = (c: Ctx) => (c.dark ? "#b9c6e4" : "#5b6f94");
const sparkles = (pts: [number, number, number, string?][]) => pts.map(([x, y, r, col], i) => at(x, y, 1, 0, P.spark(r, col ?? "#ffd24a"), "occ-twinkle", (i % 4) * 0.45)).join("");

const SOLEMN_FLAME = "#f0a000";
const glow = (x: number, y: number, r: number, col = "#ffb000") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" opacity=".14"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="${col}" opacity=".16"/>`;

/** a still, small flame used on the solemn days (no flicker, only a very slow glow) */
const stillFlame = (x: number, y: number, s: number) => glow(x, y - 10 * s, 15 * s) + at(x, y, s, 0, P.flame(SOLEMN_FLAME, "#ffe3a0"), "occ-glow");

const logs = () => `<rect x="-16" y="-4" width="32" height="4.6" rx="2.3" fill="#6b4a2b" transform="rotate(-8)"/><rect x="-16" y="-4" width="32" height="4.6" rx="2.3" fill="#82593a" transform="rotate(9)"/>`;

const MOTIFS_LIST: Motif[] = [
  // ───────────────────────── National days ─────────────────────────
  {
    key: "republic", label: "Republic Day", tone: "festive",
    theme: { s: ["#ff7a00", "#ffa63d"], k: ["#0b3a8c", "#2d86de"], b: GRN },
    art: () => at(128, 9, 0.8, 0, P.chakra(NAVY), "occ-spin") + at(160, 91, 1, 0, P.tricolour(176, 2.6, 1.5), "occ-wave") + sparkles([[330, 22, 5, SAF], [20, 6, 4, "#ffd24a"]]),
    hero: () => at(0, 0, 1.2, 0, P.chakra(NAVY), "occ-spin"),
  },
  {
    key: "independence", label: "Independence Day", tone: "festive",
    theme: { s: ["#ff7a00", "#ffa63d"], k: ["#0b3a8c", "#2d86de"], b: GRN },
    art: () => at(128, 4, 1, 0, P.bunting(206, 5, 9, [SAF, "#ffffff", GRN])) + at(78, -3, 1.05, 6, P.pennant(), "occ-sway") + sparkles([[16, 8, 4, SAF], [300, 90, 4, GRN]]),
    hero: () => at(-2, 12, 1.15, 0, P.pennant(), "occ-sway"),
  },
  {
    key: "gandhi", label: "Gandhi Jayanti", tone: "calm",
    theme: { b: "#33405e" },
    art: (c) => at(171, 57, 0.78, 0, P.spectacles(c.dark ? "#eef3ff" : "#1d2a44")) + at(240, 24, 1.0, 0, P.charkha("#a8702a"), "occ-spin-slow") + at(160, 92, 1, 0, `<path d="M0,0 C30,-4 60,3 90,-1 S150,2 176,-2" stroke="#c9a46a" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-dasharray="3 2.4"/>`),
    hero: () => at(0, 0, 1.1, 0, P.spectacles()),
  },
  {
    key: "martyrs-day", label: "Martyrs' Day (30 January)", tone: "solemn",
    theme: { s: ["#26324d", "#566a8c"], k: ["#26324d", "#566a8c"], b: "#26324d" },
    art: (c) => stillFlame(128, 15, 0.8) + at(4, 12, 1.05, -12, P.mourningRibbon(c.dark ? "#cfd8ee" : "#1c2437")),
    hero: () => at(0, 14, 1.0, 0, P.flame(SOLEMN_FLAME, "#ffe3a0")),
  },
  {
    key: "shaheedi-diwas", label: "Shaheedi Diwas (23 March)", tone: "solemn",
    theme: { s: ["#1b2a4a", "#4a6a9a"], k: ["#1b2a4a", "#4a6a9a"], b: "#1b2a4a" },
    art: () => stillFlame(112, 15, 0.6) + stillFlame(128, 11, 0.78) + stillFlame(144, 15, 0.6) + `<path d="M160,89 C200,86 280,86 332,89" stroke="#e0a100" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".85"/>`,
    hero: () => at(-10, 12, 0.7, 0, P.flame(SOLEMN_FLAME)) + at(0, 10, 0.9, 0, P.flame(SOLEMN_FLAME, "#ffe3a0")) + at(10, 12, 0.7, 0, P.flame(SOLEMN_FLAME)),
  },
  {
    key: "kargil", label: "Kargil Vijay Diwas", tone: "solemn",
    theme: { s: ["#2c3a52", "#5b718f"], k: ["#2c3a52", "#5b718f"], b: "#2c3a52" },
    art: (c) => `<g opacity="${c.dark ? 0.7 : 0.55}">${at(268, 99, 1.25, 0, P.mountains(soft(c), ink(c), true))}</g>` + stillFlame(128, 15, 0.7),
    hero: () => at(-22, 16, 0.8, 0, P.mountains("#7b8fb3", "#475b82", true)),
  },
  {
    key: "bhagat-singh", label: "Bhagat Singh Jayanti", tone: "solemn",
    theme: { s: ["#c77a00", "#f2b01e"], k: ["#1b2a4a", "#4a6a9a"], b: "#1b2a4a" },
    art: () => stillFlame(128, 15, 0.8) + at(262, 99, 0.95, 0, P.book("#fff6dc", "#c77a00")),
    hero: () => at(0, 13, 0.85, 0, P.book("#fff6dc", "#c77a00")) + at(0, -8, 0.5, 0, P.flame(SOLEMN_FLAME)),
  },
  {
    key: "udham-singh", label: "Shaheed Udham Singh", tone: "solemn",
    theme: { s: ["#1b2a4a", "#4a6a9a"], k: ["#1b2a4a", "#4a6a9a"], b: "#1b2a4a" },
    art: () => at(248, 97, 1.0, 0, P.laurel()) + at(248, 97, 1.0, 0, `<g transform="scale(-1 1)">${P.laurel()}</g>`) + stillFlame(248, 90, 0.5) + stillFlame(128, 15, 0.7),
    hero: () => at(0, 4, 0.55, 0, P.laurel()) + at(0, 4, 0.55, 0, `<g transform="scale(-1 1)">${P.laurel()}</g>`) + at(0, 4, 0.6, 0, P.flame(SOLEMN_FLAME)),
  },
  {
    key: "netaji", label: "Parakram Diwas (Netaji)", tone: "festive",
    theme: { s: ["#0b3a8c", "#2d86de"], k: ["#0b3a8c", "#2d86de"], b: "#33405e" },
    art: () => at(128, 8, 0.82, 0, P.badgeStar("#f2b01e", NAVY)) + at(160, 91, 1, 0, P.tricolour(176, 2.2, 1.3)) + sparkles([[330, 24, 4.5, SAF]]),
    hero: () => at(0, 0, 1.2, 0, P.badgeStar("#f2b01e", NAVY)),
  },
  {
    key: "ambedkar", label: "Ambedkar Jayanti", tone: "festive",
    theme: { s: ["#0a2f8f", "#2b6fe0"], k: ["#0a2f8f", "#2b6fe0"], b: "#0a2f8f" },
    art: () => at(128, 8, 0.8, 0, P.chakra("#1d5fd1"), "occ-spin") + at(255, 48, 1.15, 0, P.book("#f4f8ff", "#1d5fd1", "#1d5fd1")) + sparkles([[318, 18, 4, "#24b2ff"]]),
    hero: () => at(0, 12, 1.0, 0, P.book("#f4f8ff", "#1d5fd1", "#1d5fd1")) + at(0, -8, 0.55, 0, P.chakra("#1d5fd1")),
  },
  {
    key: "youth-day", label: "National Youth Day", tone: "festive",
    theme: { s: ["#e86a00", "#ffb000"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(232, 22, 1.0, 0, P.sun("#ffb000", "#ff7a00"), "occ-spin-slow") + sparkles([[170, 14, 4.5], [300, 14, 5], [326, 30, 3.5, "#24b2ff"]]),
    hero: () => at(0, 0, 1.0, 0, P.sun("#ffb000", "#ff7a00"), "occ-spin-slow"),
  },
  {
    key: "unity", label: "National Unity Day", tone: "festive",
    theme: { s: ["#e86a00", "#ffa63d"], k: ["#0b3a8c", "#2d86de"], b: "#0b6b1f" },
    art: () => at(255, 24, 0.95, 0, P.rings(), "occ-float") + at(128, 8, 0.55, 0, P.chakra(NAVY), "occ-spin"),
    hero: () => at(0, 0, 0.95, 0, P.rings()),
  },
  {
    key: "constitution", label: "Constitution Day", tone: "festive",
    theme: { s: ["#0a2f8f", "#2b6fe0"], k: ["#0a2f8f", "#2b6fe0"], b: "#0a2f8f" },
    art: () => at(255, 48, 1.1, -3, P.scroll()) + at(128, 9, 0.62, 0, P.chakra("#1d5fd1"), "occ-spin") + sparkles([[320, 20, 4, "#24b2ff"]]),
    hero: () => at(0, 12, 1.2, 0, P.scroll()),
  },
  {
    key: "teachers-day", label: "Teachers' Day", tone: "festive",
    theme: { s: ["#0b3a8c", "#2d86de"], k: ["#c05a00", "#f2a000"] },
    art: () => at(160, 90, 1, 0, `<path d="M0,0 C12,-5 22,5 34,0 S58,-4 70,1 S96,5 110,-1 S128,-3 138,1" stroke="#2f5db3" stroke-width="1.6" fill="none" stroke-linecap="round"/>`) + at(300, 90, 1, 160, P.pencil()) + at(136, 14, 0.9, 0, P.apple(), "occ-float") + sparkles([[322, 24, 4]]),
    hero: () => at(0, 0, 1.1, -35, P.pencil()),
  },
  {
    key: "childrens-day", label: "Children's Day", tone: "festive",
    theme: { s: ["#0b3a8c", "#24b2ff"], k: ["#e5306f", "#ff8a3d"] },
    art: () => at(318, 30, 0.95, 8, P.balloon("#ff5c8a"), "occ-float") + at(334, 36, 0.82, -6, P.balloon("#ffc933"), "occ-float", 0.8) + at(302, 34, 0.78, -12, P.balloon("#24b2ff"), "occ-float", 1.4) + sparkles([[250, 14, 4.5, "#ffc933"], [190, 8, 4, "#ff5c8a"], [140, 6, 3.6, "#24b2ff"]]),
    hero: () => at(-6, 22, 0.9, -6, P.balloon("#ff5c8a")) + at(8, 20, 0.75, 8, P.balloon("#ffc933")),
  },

  // ───────────────────────── Festivals ─────────────────────────
  {
    key: "lohri", label: "Lohri", tone: "festive",
    theme: { s: ["#b3261e", "#ff8a00"], k: ["#b3261e", "#ff8a00"] },
    art: () => at(256, 48, 1, 0, logs() + at(0, -2, 1.3, 0, P.flame("#e8453c", "#ffb000"), "occ-flick") + at(-9, -1, 0.85, -12, P.flame("#ff8a00", "#ffe08a"), "occ-flick", 0.3) + at(9, -1, 0.9, 12, P.flame("#ff8a00", "#ffe08a"), "occ-flick", 0.6)) + sparkles([[236, 8, 3.2, "#ffb000"], [276, 4, 3.8, "#ff8a00"], [292, 20, 3, "#ffd24a"], [250, -8, 3, "#ffd24a"]]),
    hero: () => at(0, 14, 1.0, 0, logs() + at(0, -2, 1.3, 0, P.flame("#e8453c", "#ffb000"), "occ-flick")),
  },
  {
    key: "sankranti", label: "Makar Sankranti", tone: "festive",
    theme: { s: ["#e86a00", "#ffb000"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(208, 10, 0.72, 14, P.kite("#ff9f1c", "#e5306f", "#ffd24a", "#ff6b8a"), "occ-float") + at(304, 4, 0.6, -12, P.kite("#24b2ff", "#ffd24a", "#0b3a8c", "#7fd3ff", true, "#24b2ff"), "occ-float", 0.9) + sparkles([[250, 16, 3.6]]),
    hero: () => at(0, -2, 0.75, 14, P.kite("#ff9f1c", "#e5306f", "#ffd24a", "#ff6b8a")),
  },
  {
    key: "pongal", label: "Pongal", tone: "festive",
    theme: { s: ["#d98e04", "#f2b01e"], k: ["#1a7f3a", "#4cb86a"] },
    art: () => at(256, 48, 1.05, 0, P.pongalPot()) + at(306, 14, 0.8, 0, P.sun("#ffb000", "#ff7a00"), "occ-spin-slow") + at(160, 92, 1, 0, P.band("dots", 90, 6, ["#fff", "#f2b01e", "#e8453c"]).replace(/fill="#fff"/g, 'fill="#fff6e0" stroke="#e8c27a" stroke-width=".4"')),
    hero: () => at(0, 14, 0.95, 0, P.pongalPot()),
  },
  {
    key: "maha-shivratri", label: "Maha Shivratri", tone: "calm",
    theme: { s: ["#2a2f9e", "#6a5bd6"], k: ["#2a2f9e", "#6a5bd6"], b: "#232a6b" },
    art: () => at(130, 8, 0.8, 0, P.crescent("#f4c542")) + at(256, 48, 0.95, 0, P.bilva()) + sparkles([[200, 12, 3.8, "#ffe08a"], [316, 16, 4, "#ffe08a"]]),
    hero: () => at(0, 12, 0.85, 0, P.bilva()),
  },
  {
    key: "holi", label: "Holi", tone: "festive",
    theme: { s: ["#e11d74", "#ff9f1c"], k: ["#7b2ff7", "#24b2ff"] },
    art: () => at(8, 8, 1, 0, P.puff("#e11d74", 16), "occ-puff") + at(118, 0, 1, 0, P.puff("#ffc400", 14), "occ-puff", 0.6) + at(250, 10, 1, 0, P.puff("#24b2ff", 16), "occ-puff", 1.1) + at(332, 40, 1, 0, P.puff("#7bd33a", 14), "occ-puff", 0.3) + at(210, 94, 1, 0, P.puff("#ff6a00", 13), "occ-puff", 0.9) + at(100, 96, 1, 0, P.puff("#a23df0", 12), "occ-puff", 1.4) + sparkles([[170, 4, 3.5, "#ff5c8a"], [296, 14, 3.5, "#ffc400"]]),
    hero: () => at(-5, 0, 0.9, 0, P.puff("#e11d74", 14)) + at(7, 3, 0.8, 0, P.puff("#ffc400", 12)) + at(0, -6, 0.7, 0, P.puff("#24b2ff", 11)),
  },
  {
    key: "ugadi", label: "Ugadi / Gudi Padwa", tone: "festive",
    theme: { s: ["#d9560b", "#ff9d1c"], k: ["#1f7a3a", "#4cb86a"] },
    art: () => at(298, 48, 1, 0, P.gudi(), "occ-sway") + at(150, 6, 1, 0, P.garland(130, 5, 8, [["#ff9d1c", "#ffc933"], ["#ffc933", "#ffe58a"]])) + sparkles([[230, 18, 4]]),
    hero: () => at(0, 20, 0.9, 0, P.gudi(), "occ-sway"),
  },
  {
    key: "ram-navami", label: "Ram Navami", tone: "festive",
    theme: { s: ["#e8630a", "#ffa63d"], k: ["#c24a00", "#ff8a1c"], b: "#7a2d00" },
    art: () => at(246, 48, 1.1, 0, P.pennant(["#ff8a1c", "#ff9d3a", "#f26b00"]), "occ-sway") + at(286, 18, 0.7, 0, P.sun("#ffb000", "#ff7a00"), "occ-spin-slow") + sparkles([[140, 10, 4]]),
    hero: () => at(-3, 12, 1.1, 0, P.pennant(["#ff8a1c", "#ff9d3a", "#f26b00"]), "occ-sway"),
  },
  {
    key: "baisakhi", label: "Baisakhi", tone: "festive",
    theme: { s: ["#c98a00", "#f2b01e"], k: ["#1f8a52", "#6cc070"] },
    art: () => at(236, 48, 1, -14, P.wheat(), "occ-sway") + at(256, 48, 1.12, 0, P.wheat("#d89412", "#f4c64a"), "occ-sway", 0.4) + at(276, 48, 1, 14, P.wheat(), "occ-sway", 0.8) + at(322, 88, 0.8, 0, P.dhol()) + sparkles([[170, 12, 4]]),
    hero: () => at(-6, 18, 0.8, -10, P.wheat()) + at(6, 18, 0.9, 8, P.wheat("#d89412", "#f4c64a")),
  },
  {
    key: "mahavir", label: "Mahavir Jayanti", tone: "calm",
    theme: { s: ["#d9468a", "#f58cb2"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(256, 48, 0.95, 0, P.lotus()) + sparkles([[196, 12, 3.8, "#f58cb2"], [318, 14, 3.6, "#f58cb2"], [136, 8, 3.4, "#f58cb2"]]),
    hero: () => at(0, 12, 1.0, 0, P.lotus()),
  },
  {
    key: "buddha", label: "Buddha Purnima", tone: "calm",
    theme: { s: ["#c98a00", "#f2c14e"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(240, 8, 0.95, 0, P.moon()) + at(286, 48, 0.8, 0, P.lotus("#ffffff", "#ffe9a8", "#fff")) + at(126, 8, 0.62, 0, P.chakra("#c98a00"), "occ-spin-slow") + sparkles([[196, 10, 3.5, "#ffe08a"]]),
    hero: () => at(0, 0, 1.2, 0, P.moon()),
  },
  {
    key: "eid-fitr", label: "Eid-ul-Fitr", tone: "festive",
    theme: { s: ["#0b7a5a", "#2bb88a"], k: ["#0b3a8c", "#2d86de"], b: "#0b4d3a" },
    art: () => at(130, 9, 0.85, 8, P.crescent("#e8b92a")) + at(300, 28, 1.0, 0, P.lantern(), "occ-sway") + at(238, 28, 0.72, 0, P.lantern("#2bb88a", "#d2fff0"), "occ-sway", 0.9) + sparkles([[196, 10, 3.8, "#e8b92a"], [326, 8, 3.8, "#e8b92a"]]),
    hero: () => at(0, 0, 1.2, 8, P.crescent("#e8b92a")),
  },
  {
    key: "eid-adha", label: "Eid-ul-Adha", tone: "festive",
    theme: { s: ["#0b6b5a", "#25a98a"], k: ["#0b3a8c", "#2d86de"], b: "#0b4d3a" },
    art: () => at(222, 48, 1.0, 0, P.mosque("#1f6a5a")) + at(130, 9, 0.8, 8, P.crescent("#e8b92a")) + sparkles([[318, 18, 4, "#e8b92a"]]),
    hero: () => at(-30, 16, 0.9, 0, P.mosque("#1f6a5a")),
  },
  {
    key: "raksha-bandhan", label: "Raksha Bandhan", tone: "festive",
    theme: { s: ["#c4161c", "#ff6a4d"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(171, 57, 0.72, 0, P.rakhi(16), "occ-pulse") + at(160, 90, 1, 0, P.band("braid", 176, 4, ["#d6213a", "#ffd36b", "#ffffff"])) + sparkles([[250, 14, 4], [318, 22, 3.6]]),
    hero: () => at(0, 0, 0.95, 0, P.rakhi(14)),
  },
  {
    key: "janmashtami", label: "Janmashtami", tone: "festive",
    theme: { s: ["#1a56b8", "#4aa3ff"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(256, 48, 1.0, 4, P.peacock()) + at(302, 94, 0.9, -4, P.flute()) + at(330, 30, 0.9, 0, P.matka(), "occ-sway") + sparkles([[200, 14, 3.8, "#ffe08a"]]),
    hero: () => at(0, 20, 0.95, 4, P.peacock()),
  },
  {
    key: "ganesh", label: "Ganesh Chaturthi", tone: "festive",
    theme: { s: ["#d63a1a", "#ff8a1c"], k: ["#0b3a8c", "#2d86de"] },
    art: () => at(236, 48, 1.05, -6, P.modak()) + at(262, 48, 1.1, 4, P.modak()) + at(298, 32, 0.9, 12, P.hibiscus()) + at(150, 8, 1, 0, P.garland(110, 4, 6, [["#ff9d1c", "#ffc933"], ["#ff5a3c", "#ff9d1c"]])) ,
    hero: () => at(-6, 10, 1.1, -6, P.modak()) + at(10, 6, 0.8, 12, P.hibiscus()),
  },
  {
    key: "onam", label: "Onam", tone: "festive",
    theme: { s: ["#0b7a4b", "#18a86b"], k: ["#b8860b", "#e0a800"] },
    art: () => at(256, 26, 0.92, 0, P.pookalam(), "occ-spin-slow") + at(160, 90, 1, 0, P.band("kasavu", 176, 5)) + sparkles([[316, 14, 3.6, "#e0a800"], [196, 14, 3.6, "#e0a800"]]),
    hero: () => at(0, 0, 1.1, 0, P.pookalam(), "occ-spin-slow"),
  },
  {
    key: "navratri", label: "Navratri", tone: "festive",
    theme: { s: ["#c2185b", "#ff7a00"], k: ["#7b1fa2", "#e91e63"] },
    art: () => ["#e53935", "#fb8c00", "#fdd835", "#43a047", "#00acc1", "#1e88e5", "#8e24aa", "#d81b60", "#6d4c41"].map((col, i) => at(148 + i * 21, 4 + Math.sin(i * 0.9) * 2.4, 1, 0, `<circle r="3.6" fill="${col}"/><circle r="3.6" fill="none" stroke="#fff" stroke-width=".6" opacity=".6"/>`, "occ-float", i * 0.18)).join("") + at(256, 28, 0.82, 0, P.dandiya(), "occ-sway"),
    hero: () => at(0, 0, 1.2, 0, P.dandiya()),
  },
  {
    key: "durga-puja", label: "Durga Puja", tone: "festive",
    theme: { s: ["#c4161c", "#ff5a3c"], k: ["#b3121a", "#e8453c"], b: "#6a0e14" },
    art: () => at(160, 87, 1, 0, P.band("lalpaar", 176, 7)) + at(256, 48, 0.95, 0, P.lotus("#e8453c", "#ffb09c", "#fff0ec")) + sparkles([[196, 12, 3.8, "#ffc933"], [320, 16, 3.8, "#ffc933"], [140, 8, 3.4, "#ffc933"]]),
    hero: () => at(0, 12, 1.0, 0, P.lotus("#e8453c", "#ffb09c", "#fff0ec")),
  },
  {
    key: "dussehra", label: "Dussehra", tone: "festive",
    theme: { s: ["#d9560b", "#ff9d1c"], k: ["#b3261e", "#e8453c"] },
    art: () => at(160, 6, 1, 0, P.garland(176, 6, 10, [["#ff9d1c", "#ffc933"], ["#ffc933", "#ffe58a"]])) + at(218, 30, 1.05, -34, P.bowArrow(), "occ-pulse") + sparkles([[318, 24, 4]]),
    hero: () => at(0, 0, 0.95, -34, P.bowArrow()),
  },
  {
    key: "karwa-chauth", label: "Karwa Chauth", tone: "festive",
    theme: { s: ["#8f1d3a", "#d8365f"], k: ["#b8860b", "#e0a800"], b: "#5c1226" },
    art: () => at(222, 10, 1.0, 0, P.moon()) + at(300, 26, 0.92, 0, P.sieve(), "occ-float") + sparkles([[170, 8, 4, "#ffe08a"], [262, 14, 3.6, "#ffe08a"], [140, 6, 3.4, "#ffe08a"]]),
    hero: () => at(0, 0, 1.1, 0, P.sieve()),
  },
  {
    key: "diwali", label: "Diwali", tone: "festive",
    theme: { s: ["#b45309", "#f59e0b"], k: ["#b45309", "#f59e0b"], b: "#5b1d0a" },
    art: () => at(194, 99, 0.78, 0, P.diya(), undefined) + at(252, 99, 0.86, 0, P.diya("#b8480f")) + at(312, 99, 0.78, 0, P.diya()) + at(130, 4, 0.8, 0, P.burst(["#ffb000", "#ff7a00", "#ffd24a"], 10, 4, 11), "occ-pop") + sparkles([[200, 12, 4.5], [262, 6, 5.5], [320, 16, 4.5, "#ff9d1c"], [150, 20, 3.4]]),
    hero: () => at(3, 3, 0.62, 0, P.diya()),
  },
  {
    key: "guru-nanak", label: "Guru Nanak Jayanti", tone: "calm",
    theme: { s: ["#0b3a8c", "#24b2ff"], k: ["#0b3a8c", "#24b2ff"], b: "#0b3a8c" },
    art: () => at(256, 46, 1.25, 0, P.halo("#f2b01e")) + at(256, 49, 0.75, 0, P.diya("#c2561a", "#ffb000")) + sparkles([[196, 10, 3.6, "#f2c14e"], [318, 12, 3.6, "#f2c14e"]]),
    hero: () => at(0, 6, 1.0, 0, P.halo("#f2b01e")) + at(0, 10, 0.8, 0, P.diya()),
  },
  {
    key: "christmas", label: "Christmas", tone: "festive",
    theme: { s: ["#c8102e", "#ef4444"], k: ["#0e6b3a", "#2f9e5b"] },
    art: () => at(124, 6, 1, 0, P.lights(212, 6, 12, ["#ef4444", "#ffc933", "#2f9e5b", "#24b2ff"])) + at(52, -6, 0.95, -8, P.holly()) + at(296, 48, 0.95, 0, P.tree()) + at(168, 38, 1, 0, P.snowflake("#7fc0f2"), "occ-float") + sparkles([[16, 22, 3.4, "#9fd3ff"]]),
    hero: () => at(0, 15, 1.0, 0, P.tree()),
  },
  {
    key: "new-year", label: "New Year", tone: "festive",
    theme: { s: ["#0b2a6f", "#2a6fd0"], k: ["#b8860b", "#f2c14e"] },
    art: (c) => at(130, 4, 0.9, 0, P.burst(["#ffb000", "#24b2ff", "#ff5c8a"], 10, 4, 11), "occ-pop") + at(318, 14, 0.8, 0, P.burst(["#24b2ff", "#ffd24a", "#7bd33a"], 8, 4, 11), "occ-pop", 0.7) + at(160, -8, 1, 0, P.confetti(160, 30, 14, ["#ffb000", "#24b2ff", "#ff5c8a", "#7bd33a"])) + `<text x="255" y="30" text-anchor="middle" font-size="19" font-weight="800" fill="#d99a00" style="font-family:var(--font-bricolage),system-ui,sans-serif;letter-spacing:.04em">${c.year}</text>`,
    hero: () => at(0, 0, 1.3, 0, P.burst(["#ffb000", "#24b2ff", "#ff5c8a"], 10, 4, 11), "occ-pop"),
  },

  // ───────────────────────── Awareness / global ─────────────────────────
  {
    key: "womens-day", label: "Women's Day", tone: "festive",
    theme: { s: ["#6d28d9", "#c026d3"], k: ["#be185d", "#ec4899"], b: "#4c1d95" },
    art: () => at(232, 48, 0.95, -14, P.mimosa()) + at(262, 48, 1.05, 6, P.mimosa()) + at(160, 91, 1, 0, `<path d="M0,0 C40,-3 90,3 176,-1" stroke="#a855f7" stroke-width="1.6" fill="none" stroke-linecap="round"/>`) + sparkles([[318, 18, 4, "#c084fc"]]),
    hero: () => at(0, 20, 0.95, 0, P.mimosa()),
  },
  {
    key: "earth-day", label: "Earth Day", tone: "calm",
    theme: { s: ["#0b6b3a", "#3fae5a"], k: ["#0b3a8c", "#24b2ff"] },
    art: () => at(236, 24, 0.95, 0, P.globe(), "occ-spin-slow") + at(292, 48, 0.9, 0, P.sapling()) + sparkles([[170, 12, 3.6, "#7bd33a"]]),
    hero: () => at(0, 0, 1.2, 0, P.globe()),
  },
  {
    key: "environment-day", label: "World Environment Day", tone: "calm",
    theme: { s: ["#0a6b3a", "#3fae5a"], k: ["#0a6b3a", "#58c070"] },
    art: () => at(250, 48, 1.35, 0, P.sapling()) + at(306, 14, 0.7, 0, P.sun("#ffb000", "#ff9d1c"), "occ-spin-slow") + at(186, 10, 0.6, 24, P.leaf("#58c070"), "occ-float") + at(160, 12, 0.5, -30, P.leaf("#3fae5a"), "occ-float", 1),
    hero: () => at(0, 14, 1.2, 0, P.sapling()),
  },
  {
    key: "yoga-day", label: "International Yoga Day", tone: "calm",
    theme: { s: ["#0f5ea8", "#3aa0e8"], k: ["#e07a1f", "#ffb000"] },
    art: () => `<g opacity=".5">${at(256, 26, 1.5, 0, P.sun("#ffb000", "#ff9d1c"), "occ-spin-slow")}</g>` + at(256, 50, 0.95, 0, P.yoga("#0f5ea8")),
    hero: () => at(0, 8, 1.0, 0, P.yoga("#0f5ea8")),
  },
  {
    key: "mothers-day", label: "Mother's Day", tone: "festive",
    theme: { s: ["#be185d", "#f472b6"], k: ["#be185d", "#f472b6"], b: "#831843" },
    art: () => at(236, 24, 0.9, -14, P.carnation()) + at(260, 22, 1.0, 0, P.carnation("#ff7aa8", "#ffc2d6")) + at(284, 24, 0.9, 14, P.carnation()) + sparkles([[170, 12, 3.8, "#f9a8d4"], [320, 12, 3.6, "#f9a8d4"]]),
    hero: () => at(-6, 12, 0.9, -10, P.carnation()) + at(8, 10, 1.0, 8, P.carnation("#ff7aa8", "#ffc2d6")),
  },
  {
    key: "friendship", label: "Friendship Day", tone: "festive",
    theme: { s: ["#0b3a8c", "#24b2ff"], k: ["#e5306f", "#ff8a3d"] },
    art: () => at(150, 88, 1, 0, P.band("braid", 186, 6, ["#e5306f", "#ffc933", "#24b2ff", "#7bd33a"])) + at(318, 88, 1, 0, `<path d="M0,0 C6,-8 12,-2 8,4 C4,8 -2,2 0,0Z M0,0 C-2,8 6,12 9,8" fill="#e5306f" stroke="none"/>`) + sparkles([[250, 12, 4.4, "#ffc933"], [190, 8, 3.8, "#24b2ff"], [310, 20, 3.6, "#e5306f"]]),
    hero: () => at(-17, -4, 1.0, 0, P.band("braid", 34, 8, ["#e5306f", "#ffc933", "#24b2ff"])),
  },
];

export const MOTIFS: Record<string, Motif> = Object.fromEntries(MOTIFS_LIST.map((m) => [m.key, m]));
export const MOTIF_KEYS = MOTIFS_LIST.map((m) => m.key);
export const motifOptions = MOTIFS_LIST.map((m) => ({ key: m.key, label: m.label, tone: m.tone }));

/** Markup for the art layer (SVG children in wordmark-box units). Empty for an unknown motif. */
export function motifArt(key: string, ctx: Ctx): string {
  return MOTIFS[key]?.art(ctx) ?? "";
}
/** Markup for the icon badge (children centred on 0,0, ~30 units across). */
export function motifHero(key: string, ctx: Ctx): string {
  return MOTIFS[key]?.hero(ctx) ?? "";
}
export function motifTheme(key: string): Theme | undefined {
  return MOTIFS[key]?.theme;
}
