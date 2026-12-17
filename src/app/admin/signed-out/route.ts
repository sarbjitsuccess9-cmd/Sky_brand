import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { destroySession, getSession } from "@/lib/session";

// Where the console sends someone whose shift ended / who is outside their hours or network (see staffv2/gate.ts):
// clears the sign-in cookie, then shows the sign-in page with the reason.
export async function GET(req: NextRequest) {
  const why = req.nextUrl.searchParams.get("why") ?? "";
  // With a secret sign-in path, only someone who really holds a staff session is told where it is.
  const had = (await getSession()) !== null;
  if (!had && env.adminLoginPath !== "/admin/login") return new NextResponse("Not found", { status: 404 });
  await destroySession();
  const url = new URL(env.adminLoginPath, req.nextUrl.origin);
  if (/^[a-z_]{3,24}$/.test(why)) url.searchParams.set("blocked", why);
  return NextResponse.redirect(url);
}
