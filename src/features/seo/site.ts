import "server-only";
import { env } from "@/lib/env";

/** Public origin of the site (APP_URL, no trailing slash). */
export const siteUrl = () => env.appUrl;

export const absUrl = (path: string) => (/^https?:\/\//i.test(path) ? path : `${siteUrl()}${path.startsWith("/") ? "" : "/"}${path}`);

/** True only for a real public https origin: IndexNow and "live" claims must never use localhost / private hosts. */
export function isPublicHttpsSite(url = siteUrl()): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) || h === "::1") return false;
    return true;
  } catch {
    return false;
  }
}

/** Escape text for XML. */
export const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** MySQL "2026-12-06 10:00:00" (server local) → ISO string for sitemaps. */
export function isoOf(v: string | Date | null | undefined): string | undefined {
  if (!v) return undefined;
  const d = typeof v === "string" ? new Date(v.replace(" ", "T")) : v;
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function truncate(s: string, n: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n - 30))}…`;
}
