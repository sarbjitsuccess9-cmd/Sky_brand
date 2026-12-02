import { NextResponse } from "next/server";
import { recordClick } from "@/features/seller/ads/serve";

// Ad click tracker: counts the click, charges the CPC and forwards to the ad's destination.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const dest = Number.isInteger(id) && id > 0 ? await recordClick(id) : "/";
  return NextResponse.redirect(new URL(dest, req.url), 302);
}
