import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { can } from "@/features/admin/access";
import { OAUTH_AUTH, redirectUri, YT_SCOPES, youtubeConfigured } from "@/features/youtube/api";

// Step 1: staff with "Videos & YouTube → edit" are sent to Google's consent screen for the channel they want to publish to.
export async function GET() {
  if (!(await can("youtube", "edit"))) return NextResponse.redirect(new URL("/admin/forbidden?module=youtube&need=edit", env.appUrl));
  if (!youtubeConfigured()) return NextResponse.redirect(new URL("/admin/youtube?error=not_configured", env.appUrl));
  const nonce = randomBytes(18).toString("hex");
  (await cookies()).set("sky_yt_state", nonce, { httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/api/youtube", maxAge: 600 });
  const u = new URL(OAUTH_AUTH);
  u.searchParams.set("client_id", env.google.clientId);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", YT_SCOPES.join(" "));
  u.searchParams.set("access_type", "offline"); // needed to receive a refresh token
  u.searchParams.set("prompt", "consent select_account");
  u.searchParams.set("state", nonce);
  return NextResponse.redirect(u);
}
