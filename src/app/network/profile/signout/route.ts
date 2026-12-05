import { NextResponse } from "next/server";
import { destroySession } from "@/lib/session";

// Landing point when a device was signed out from the profile page (clears the cookie, then back to sign-in).
export async function GET(req: Request) {
  await destroySession();
  return NextResponse.redirect(new URL("/login?as=network", req.url));
}
