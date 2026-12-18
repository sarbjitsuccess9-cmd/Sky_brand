import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { exec } from "@/lib/db";
import { can } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { getSession } from "@/lib/session";
import { encryptSecret } from "@/features/gateways/crypto";
import { exchangeCode, myChannel, YT_SCOPES } from "@/features/youtube/api";

// Step 2: Google sends the browser back with ?code. Same signed-in staff member, same one-time nonce, then the refresh token is saved encrypted.
export async function GET(req: Request) {
  const back = (q: string) => NextResponse.redirect(new URL(`/admin/youtube?${q}`, env.appUrl));
  const url = new URL(req.url);
  const jar = await cookies();
  const nonce = jar.get("sky_yt_state")?.value;
  jar.delete({ name: "sky_yt_state", path: "/api/youtube" });
  if (!(await can("youtube", "edit"))) return NextResponse.redirect(new URL("/admin/forbidden?module=youtube&need=edit", env.appUrl));
  if (url.searchParams.get("error")) return back("error=denied");
  const code = url.searchParams.get("code");
  if (!code || !nonce || url.searchParams.get("state") !== nonce) return back("error=state");
  try {
    const t = await exchangeCode(code);
    if (!t.access_token) return back("error=token");
    if (!t.refresh_token) return back("error=no_refresh"); // Google only sends it on a fresh consent; prompt=consent normally guarantees it
    if (!(t.scope ?? "").includes("youtube.upload")) return back("error=scope");
    const ch = await myChannel(t.access_token);
    if (!ch) return back("error=no_channel");
    const s = await getSession();
    await exec(
      `INSERT INTO sky_youtube_channel (id, channel_id, channel_title, refresh_token_enc, scope, connected_by) VALUES (1,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE channel_id = VALUES(channel_id), channel_title = VALUES(channel_title), refresh_token_enc = VALUES(refresh_token_enc), scope = VALUES(scope), connected_by = VALUES(connected_by), connected_at = NOW()`,
      [ch.id, ch.title.slice(0, 150), encryptSecret(t.refresh_token), YT_SCOPES.join(" ").slice(0, 390), s?.uid ?? null]);
    await audit("youtube.channel.connect", `channel:${ch.id}`, ch.title);
    return back("connected=1");
  } catch {
    return back("error=exchange");
  }
}
