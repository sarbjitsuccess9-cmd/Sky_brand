import { ipFromHeaders } from "@/lib/clientIp";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { exec, one } from "@/lib/db";

// Tracked creator link: /influencers/go/<track_code>. Logs one click (hashed IP, de-duplicated per minute) and sends the visitor
// to the brand's product link with utm tags. Only links the brand typed into the campaign are ever redirected to (http/https).
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = (await ctx.params).code.replace(/[^a-z0-9]/gi, "").slice(0, 16);
  const row = await one<{ id: number; product_link: string | null; status: string }>(
    `SELECT e.id, c.product_link, e.status FROM sky_influencer_engagements e JOIN sky_influencer_campaigns c ON c.id = e.campaign_id WHERE e.track_code = ?`,
    [code],
  );
  if (!row?.product_link || ["declined", "cancelled"].includes(row.status)) return NextResponse.redirect(new URL("/influencers", req.url));
  const fwd = ipFromHeaders((n) => req.headers.get(n));
  const ip = createHash("sha256").update(`${fwd}|${req.headers.get("user-agent") ?? ""}`).digest("hex").slice(0, 16);
  const dup = await one("SELECT id FROM sky_influencer_clicks WHERE engagement_id = ? AND ip_hash = ? AND created_at > NOW() - INTERVAL 1 MINUTE", [row.id, ip]);
  if (!dup) await exec("INSERT INTO sky_influencer_clicks (engagement_id, ip_hash) VALUES (?, ?)", [row.id, ip]);
  let dest: URL;
  try {
    dest = new URL(row.product_link, req.url);
    if (!["http:", "https:"].includes(dest.protocol)) throw new Error("bad");
  } catch {
    return NextResponse.redirect(new URL("/influencers", req.url));
  }
  dest.searchParams.set("utm_source", "sky_creator");
  dest.searchParams.set("utm_medium", "influencer");
  dest.searchParams.set("utm_campaign", code);
  return NextResponse.redirect(dest);
}
