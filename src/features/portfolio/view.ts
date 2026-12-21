import type { CSSProperties } from "react";
import type { PortfolioData } from "./types";
const THEMES = { light: { bg: "#ffffff", ink: "#0b1220", muted: "#5b6476", line: "#e5e7eb", soft: "#f5f7fa" }, warm: { bg: "#f6f1e8", ink: "#2a2118", muted: "#6f6354", line: "#e0d6c4", soft: "#efe7d8" }, dark: { bg: "#0b1220", ink: "#f3f4f6", muted: "#9aa3b2", line: "#243049", soft: "#121b2e" } } as const;
export const themeVars = (d: PortfolioData): CSSProperties => {
  const t = THEMES[d.theme];
  return { "--pf-bg": t.bg, "--pf-ink": t.ink, "--pf-muted": t.muted, "--pf-line": t.line, "--pf-soft": t.soft, "--pf-accent": d.accent } as CSSProperties;
};
export const waLink = (p: string) => { const n = p.replace(/\D/g, ""); return n ? `https://wa.me/${n.length === 10 ? "91" + n : n}` : null; };
