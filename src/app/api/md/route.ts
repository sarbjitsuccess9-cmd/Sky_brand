import { allowShared, clientIp } from "@/lib/rateLimit";
import { htmlToMarkdown, safePublicPath } from "@/features/agents/markdown";
import { siteUrl } from "@/features/seo/site";

export const dynamic = "force-dynamic";

// Markdown version of any public page. Reached via `Accept: text/markdown` (src/proxy.ts) or `/<page>.md` (next.config.ts rewrites).
const H = { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept", "X-Content-Type-Options": "nosniff" };

export async function GET(req: Request) {
  // Rewrites keep the ORIGINAL url in route handlers, so the target page arrives (1) in a header set by src/proxy.ts for `Accept: text/markdown`,
  // (2) as the request path itself for the `/<page>.md` rewrites, or (3) as `?path=` when called directly.
  const url = new URL(req.url);
  let raw: string | null = null;
  const hdr = req.headers.get("x-sky-md-path");
  const negotiated = !!hdr; // same URL as the HTML page, so a shared cache must never keep it (it may ignore Vary)
  if (hdr) { try { raw = decodeURIComponent(hdr); } catch { raw = null; } }
  else if (url.searchParams.get("path")) raw = url.searchParams.get("path");
  else if (url.pathname.endsWith(".md")) raw = url.pathname === "/index.md" ? "/" : url.pathname;
  const path = safePublicPath(raw);
  if (!path) return new Response("Not a public page.\n", { status: 404, headers: { ...H, "Cache-Control": "public, s-maxage=60" } });
  if (!(await allowShared(`md:${await clientIp()}`, 60, 60_000))) return new Response("Too many requests.\n", { status: 429, headers: { ...H, "Retry-After": "60" } });
  const clean = path.endsWith(".md") ? path.slice(0, -3) || "/" : path;
  try {
    // Plain HTML of the same page (no Accept: text/markdown, so the proxy does not rewrite it back here). Try this server's own port first; hosts that
    // do not expose it (Passenger, containers) fall back to the public address, which is the same app behind the CDN.
    const init = { headers: { Accept: "text/html", "User-Agent": "SkyBrand-markdown/1.0", "X-Sky-Md": "1" }, redirect: "manual" as const, signal: AbortSignal.timeout(15_000) };
    const bases = [`http://127.0.0.1:${process.env.PORT || 3000}`, siteUrl()].filter((b, i, a) => a.indexOf(b) === i);
    let res: Response | null = null;
    for (const base of bases) {
      try { res = await fetch(`${base}${clean}`, init); if (res.ok || base === bases[bases.length - 1]) break; } catch { /* try the next base */ }
    }
    if (!res) throw new Error("no origin reachable");
    if (res.status >= 300 && res.status < 400) return new Response(null, { status: 307, headers: { ...H, Location: res.headers.get("location") ?? "/" } });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) return new Response(`This page is not available (${res.status}).\n`, { status: res.status === 404 ? 404 : 502, headers: { ...H, "Cache-Control": "public, s-maxage=30" } });
    const md = await htmlToMarkdown(await res.text(), clean);
    return new Response(md, { headers: { ...H, "Cache-Control": negotiated ? "private, max-age=300" : "public, max-age=0, s-maxage=300, stale-while-revalidate=3600", "x-markdown-tokens": String(Math.ceil(md.length / 4)) } });
  } catch {
    return new Response("Could not build the Markdown version. Try again shortly.\n", { status: 502, headers: { ...H, "Cache-Control": "no-store" } });
  }
}
