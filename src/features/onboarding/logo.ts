// Builds the "we've got it" monogram logo. Same code renders the preview (browser) and the saved file (server),
// and every input is normalised so the saved SVG can only ever contain our own markup.
import type { LogoFont, LogoShape, LogoStyle } from "./types";

export const LOGO_SHAPES: LogoShape[] = ["squircle", "circle", "hexagon", "arch"];
export const LOGO_FONTS: LogoFont[] = ["serif", "sans", "mono"];
export const LOGO_PALETTES: { bg: string; fg: string }[] = [
  { bg: "#1463ff", fg: "#ffffff" },
  { bg: "#05070d", fg: "#22d3ee" },
  { bg: "#1b1712", fg: "#e8c48a" },
  { bg: "#0f2a22", fg: "#6adfae" },
  { bg: "#7a2e0e", fg: "#ffd27a" },
  { bg: "#ffffff", fg: "#05070d" },
  { bg: "#c8102e", fg: "#ffffff" },
  { bg: "#7c5cff", fg: "#ffffff" },
];

const HEX = /^#[0-9a-f]{6}$/i;

export function monogram(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const letters = words.length >= 2 ? words[0]![0]! + words[1]![0]! : (words[0] ?? "S").slice(0, 2);
  return letters.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 2) || "S";
}

export function normaliseStyle(s: Partial<LogoStyle> | undefined): LogoStyle {
  return {
    shape: LOGO_SHAPES.includes(s?.shape as LogoShape) ? (s!.shape as LogoShape) : "squircle",
    font: LOGO_FONTS.includes(s?.font as LogoFont) ? (s!.font as LogoFont) : "serif",
    bg: s?.bg && HEX.test(s.bg) ? s.bg : "#1463ff",
    fg: s?.fg && HEX.test(s.fg) ? s.fg : "#ffffff",
  };
}

export function buildLogoSvg(name: string, style: Partial<LogoStyle>): string {
  const s = normaliseStyle(style);
  const text = monogram(name);
  const shape =
    s.shape === "circle"
      ? `<circle cx="96" cy="96" r="92" fill="${s.bg}"/>`
      : s.shape === "hexagon"
        ? `<path d="M96 4 176 50v92l-80 46-80-46V50z" fill="${s.bg}"/>`
        : s.shape === "arch"
          ? `<path d="M8 188V96a88 88 0 0 1 176 0v92z" fill="${s.bg}"/>`
          : `<rect x="4" y="4" width="184" height="184" rx="52" fill="${s.bg}"/>`;
  const family =
    s.font === "serif" ? "Georgia, 'Times New Roman', serif" : s.font === "mono" ? "'Courier New', monospace" : "'Helvetica Neue', Arial, sans-serif";
  const weight = s.font === "serif" ? "400" : "800";
  const italic = s.font === "serif" ? ` font-style="italic"` : "";
  const size = text.length > 1 ? 82 : 104;
  const y = s.shape === "arch" ? 132 : 124;
  const ring = s.bg.toLowerCase() === "#ffffff" ? `<rect x="5" y="5" width="182" height="182" rx="51" fill="none" stroke="#05070d" stroke-opacity=".12" stroke-width="2"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192">${shape}${s.shape === "squircle" ? ring : ""}<text x="96" y="${y}" text-anchor="middle" font-family="${family}" font-size="${size}" font-weight="${weight}"${italic} fill="${s.fg}" letter-spacing="-2">${text}</text></svg>`;
}

export function logoDataUri(name: string, style: Partial<LogoStyle>): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(buildLogoSvg(name, style))}`;
}
