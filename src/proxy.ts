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

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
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

export const config = { matcher: ["/engine/:path*", "/admin/:path*", "/:slug([A-Za-z0-9_-]{6,60})"] };
