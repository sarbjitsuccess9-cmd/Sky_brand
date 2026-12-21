import { slugFromHost } from "@/lib/storeHost";
import { NextResponse, type NextRequest } from "next/server";
import { ipFromHeaders } from "@/lib/clientIp";
import { ipAllowed, parseAllowList } from "@/lib/ipAllow";
import { DEFAULT_ADMIN_LOGIN, resolveAdminLoginPath } from "@/lib/adminPath";

// Runs before /engine and /admin pages (and single-word paths, to catch the secret staff sign-in address).
//  1. Gives Server Components the request path (layouts can't read it): the Engine layout uses it to send businesses that haven't finished setup
//     to /engine/setup; the Admin layout uses it to enforce per-module staff permissions and the forced password change. The header is always
//     overwritten here, never trusted from the client.
//  2. Staff sign-in hardening (docs/SECURITY.md):
//       ADMIN_LOGIN_PATH  — the sign-in page lives at that secret path; /admin/login and every /admin page for a signed-out visitor answer 404.
//       ADMIN_ALLOWED_IPS — comma/space separated addresses or CIDR ranges; anyone else gets 404 for the whole staff area.
//     One-time links (/admin/setup-password, /admin/invite/…) stay reachable from any network because the token is the proof and they are
//     how the very first password gets set; signing in afterwards is still subject to the allow-list.
const PUBLIC_STAFF = [/^\/admin\/setup-password\/?$/, /^\/admin\/invite\/[^/]+\/?$/];

function notFound(req: NextRequest) {
  return NextResponse.rewrite(new URL("/__not-found", req.url), { status: 404, headers: { "Cache-Control": "no-store" } });
}

// Agents ask for Markdown with `Accept: text/markdown` (RFC 9110 content negotiation). Serve it for public pages only; browsers never send it.
const MD_BLOCK = /^\/(api|_next|admin|engine|seller|network|franchise|pro|account|checkout|cart|login|signup|forgot|reset|i|ads|learn\/my|uploads|c|rate|offline|webinars\/host|opportunities\/(mine|track)|staff|media|fonts|icons|pdf-fonts|pdfjs|demo|\.well-known)(\/|$)/;
function prefersMarkdown(accept: string | null): boolean {
  if (!accept || !/text\/markdown/i.test(accept)) return false;
  let md = -1, html = -1;
  accept.split(",").forEach((part, i) => {
    const [type, ...params] = part.trim().toLowerCase().split(";");
    const q = Number(params.map((p) => p.trim()).find((p) => p.startsWith("q="))?.slice(2) ?? 1);
    if (type === "text/markdown" && md < 0) md = q * 1000 - i;
    if ((type === "text/html" || type === "application/xhtml+xml") && html < 0) html = q * 1000 - i;
  });
  return md > 0 && (html < 0 || md >= html);
}

// Store sub-domains (<store>.skybrand.in): the store lives at /store/<slug> internally. Only active when STORE_SUBDOMAINS=1.
const SHARED_PREFIX = /^\/(_next|api|media|fonts|icons|uploads|pdf-fonts|pdfjs|demo|offline|favicon\.ico|manifest\.webmanifest)(\/|$)/;
function storeSubdomain(req: NextRequest): NextResponse | null {
  const slug = slugFromHost(req.headers.get("host"));
  if (!slug) return null;
  const path = req.nextUrl.pathname;
  if (SHARED_PREFIX.test(path)) return NextResponse.next();
  if (path === "/robots.txt" || path === "/sitemap.xml") return NextResponse.rewrite(new URL(`/store-seo/${slug}${path}`, req.url));
  if (path === "/" || path === "/p" || path.startsWith("/p/") || path.startsWith("/o/")) return NextResponse.rewrite(new URL(`/store/${slug}${path === "/" ? "" : path}`, req.url));
  // Anything else (cart, login, shop…) belongs to the main site.
  const apex = new URL(process.env.APP_URL || req.url);
  return NextResponse.redirect(new URL(`${path}${req.nextUrl.search}`, apex.origin), 308);
}

export function proxy(req: NextRequest) {
  const sub = storeSubdomain(req);
  if (sub) return sub;
  const path = req.nextUrl.pathname;
  if (req.method === "GET" && !MD_BLOCK.test(path) && !/\.[a-z0-9]{2,5}$/i.test(path) && prefersMarkdown(req.headers.get("accept"))) {
    const headers = new Headers(req.headers);
    headers.set("x-sky-md-path", encodeURIComponent(path + req.nextUrl.search)); // route handlers keep the original URL, so pass the target in a header
    return NextResponse.rewrite(new URL("/api/md", req.url), { request: { headers } });
  }
  const secret = resolveAdminLoginPath(process.env.ADMIN_LOGIN_PATH);
  const secretOn = secret !== DEFAULT_ADMIN_LOGIN;
  const allow = parseAllowList(process.env.ADMIN_ALLOWED_IPS);

  const staffArea = path === "/admin" || path.startsWith("/admin/") || (secretOn && path === secret);
  if (staffArea && !PUBLIC_STAFF.some((r) => r.test(path))) {
    if (allow.length && !ipAllowed(ipFromHeaders((n) => req.headers.get(n)), allow)) return notFound(req);
  }

  const headers = new Headers(req.headers);
  if (secretOn) {
    if (path === secret) {
      headers.set("x-sky-path", DEFAULT_ADMIN_LOGIN);
      return NextResponse.rewrite(new URL(DEFAULT_ADMIN_LOGIN, req.url), { request: { headers } });
    }
    if (path.startsWith("/admin/login")) return notFound(req);
    // Signed-out visitors learn nothing about the staff area (a missing page, not a redirect to the secret address).
    const open = PUBLIC_STAFF.some((r) => r.test(path)) || path === "/admin/signed-out";
    if (path.startsWith("/admin") && !open && !req.cookies.get("sky_session")) return notFound(req);
  }
  if (!path.startsWith("/admin") && !path.startsWith("/engine")) return NextResponse.next(); // single-word public path: nothing to do

  headers.set("x-sky-path", path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    "/engine/:path*",
    "/admin/:path*",
    "/:slug([A-Za-z0-9_-]{6,60})",
    // <store>.<domain> hosts (store sub-domains) — a no-op unless STORE_SUBDOMAINS=1.
    { source: "/:path*", has: [{ type: "host", value: "[a-z0-9-]+\\.[a-z0-9-]+\\.[a-z]{2,}" }] },
    // Only requests that ask for Markdown reach the proxy through this entry.
    { source: "/:path*", has: [{ type: "header", key: "accept", value: ".*text/markdown.*" }] },
  ],
};
