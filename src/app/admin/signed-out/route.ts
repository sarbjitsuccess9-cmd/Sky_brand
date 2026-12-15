import { NextResponse, type NextRequest } from "next/server";
import { destroySession } from "@/lib/session";

// Where the console sends someone whose shift ended / who is outside their hours or network (see staffv2/gate.ts):
// clears the sign-in cookie, then shows the sign-in page with the reason.
export async function GET(req: NextRequest) {
  const why = req.nextUrl.searchParams.get("why") ?? "";
  await destroySession();
  const url = new URL("/admin/login", req.nextUrl.origin);
  if (/^[a-z_]{3,24}$/.test(why)) url.searchParams.set("blocked", why);
  return NextResponse.redirect(url);
}
