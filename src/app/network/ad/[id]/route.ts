import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { trackAdClick } from "@/features/mlm/media/queries";

// Counts a click on a dashboard ad, then sends the member to its link (only same-site paths or http(s) URLs).
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const s = await getSession();
  const target = Number.isInteger(id) && id > 0 && s?.role === "network" ? await trackAdClick(id) : null;
  return NextResponse.redirect(new URL(target ?? "/network", req.url));
}
