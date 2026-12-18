import "server-only";
import { absUrl } from "@/features/seo/site";

// HTML → Markdown for agents (Accept: text/markdown, or /<page>.md). Only the page's <main> content is converted, so the header,
// footer, cookie bars and scripts never cost an agent tokens. The page is fetched from this same server (never a user-supplied host).
const PRIVATE_PREFIX = ["/api/", "/admin", "/engine", "/seller", "/network", "/franchise", "/pro/", "/account", "/checkout", "/cart", "/login", "/signup", "/forgot", "/reset", "/i/", "/ads/go/", "/track", "/learn/my", "/uploads/", "/c/", "/rate/", "/offline", "/webinars/host", "/opportunities/mine", "/opportunities/track", "/staff/", "/_next/", "/__"];

/** Accept the path only if it is a plain, public, same-site path. */
export function safePublicPath(raw: string | null): string | null {
  if (!raw || raw.length > 400 || !raw.startsWith("/") || raw.startsWith("//") || /[\\\u0000-\u001f]/.test(raw)) return null;
  let p: string;
  try { p = decodeURIComponent(raw.split("?")[0]); } catch { return null; }
  if (/\.(?:[a-z0-9]{2,5})$/i.test(p) && !p.endsWith(".md")) return null; // files (images, xml…) are not pages
  if (PRIVATE_PREFIX.some((x) => p === x.replace(/\/$/, "") || p.startsWith(x))) return null;
  return raw;
}

const pick = (html: string, re: RegExp) => (re.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim();
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function htmlToMarkdown(html: string, pagePath: string): Promise<string> {
  const { default: Turndown } = await import("turndown");
  const title = decode(pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i));
  const description = decode(pick(html, /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) || pick(html, /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i));
  const main = /<main[\s>][\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<body[\s\S]*<\/body>/i.exec(html)?.[0] ?? html;

  const td = new Turndown({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*", linkStyle: "inlined" });
  const DROP = new Set(["SCRIPT", "STYLE", "SVG", "NOSCRIPT", "TEMPLATE", "IFRAME", "BUTTON", "SELECT", "INPUT", "TEXTAREA", "VIDEO", "AUDIO", "CANVAS", "DIALOG"]);
  td.remove((n) => DROP.has(n.nodeName.toUpperCase()));
  td.addRule("hidden", { filter: (n) => (n as { getAttribute?: (a: string) => string | null }).getAttribute?.("aria-hidden") === "true" || (n as { hasAttribute?: (a: string) => boolean }).hasAttribute?.("hidden") === true, replacement: () => "" });
  td.addRule("img", { filter: "img", replacement: (_c, n) => { const el = n as unknown as { getAttribute: (a: string) => string | null }; const alt = (el.getAttribute("alt") ?? "").trim(); const src = el.getAttribute("src") ?? ""; return alt && /^(\/|https?:)/.test(src) ? `![${alt}](${absUrl(src.startsWith("/_next/image") ? "/" : src)})` : ""; } });
  td.addRule("abs-links", { filter: (n) => n.nodeName === "A" && /^\//.test((n as unknown as { getAttribute: (a: string) => string | null }).getAttribute("href") ?? ""), replacement: (c, n) => { const href = (n as unknown as { getAttribute: (a: string) => string | null }).getAttribute("href") ?? ""; const label = c.trim(); return label ? `[${label}](${absUrl(href)})` : ""; } });

  let md = td.turndown(main).replace(/\n{3,}/g, "\n\n").replace(/[ \t]+\n/g, "\n").trim();
  if (md.length > 200_000) md = `${md.slice(0, 200_000)}\n\n…(truncated)`;
  const head = [`# ${title || pagePath}`, `Source: ${absUrl(pagePath)}`, description ? `> ${description}` : ""].filter(Boolean).join("\n\n");
  // Avoid a duplicate title when the page body already starts with the same h1.
  const body = md.replace(new RegExp(`^#\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\n+`, "i"), "");
  return `${head}\n\n${body}\n`;
}
