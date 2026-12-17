import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env, googleEnabled } from "@/lib/env";
import { safePath } from "@/lib/safeRedirect";
import { homeFor, parseRole } from "@/features/auth/userTypes";

// Step 1 of Google sign-in: send the browser to Google's consent screen.
//   /api/auth/google?as=<customer|entrepreneur|vendor|retailer|network|franchise>&next=/path
//   (the old values as=business / as=shop still work)
export async function GET(req: Request) {
  const url = new URL(req.url);
  const as = parseRole(url.searchParams.get("as"));
  const rawNext = url.searchParams.get("next") || homeFor(as);
  const next = safePath(rawNext, homeFor(as));
  if (!googleEnabled()) {
    return NextResponse.redirect(new URL(`/login?as=${as}&error=google_not_configured`, env.appUrl));
  }
  const nonce = randomBytes(16).toString("hex");
  const jar = await cookies();
  jar.set("sky_g_state", JSON.stringify({ nonce, as, next }), { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/", maxAge: 600 });

  const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  google.searchParams.set("client_id", env.google.clientId);
  google.searchParams.set("redirect_uri", `${env.appUrl}/api/auth/google/callback`);
  google.searchParams.set("response_type", "code");
  google.searchParams.set("scope", "openid email profile");
  google.searchParams.set("state", nonce);
  google.searchParams.set("prompt", "select_account");
  return NextResponse.redirect(google);
}
