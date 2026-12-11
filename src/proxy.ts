import { NextResponse, type NextRequest } from "next/server";

// Gives Server Components the request path (layouts can't read it): the Engine layout uses it to send
// businesses that haven't finished setup to /engine/setup; the Admin layout uses it to enforce per-module staff permissions and the forced password change. The header is always overwritten here, never trusted from the client.
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-sky-path", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/engine/:path*", "/admin/:path*"] };
