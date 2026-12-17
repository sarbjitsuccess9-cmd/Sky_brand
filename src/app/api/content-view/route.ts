import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { exec } from "@/lib/db";
import { allow, clientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

// POST /api/content-view { kind: "post" | "product", id } — the view counter for cached pages (see ContentView.tsx). No cookies, no personal data.
const Body = z.object({ kind: z.enum(["post", "product"]), id: z.number().int().positive() });

export async function POST(req: NextRequest) {
  // One viewer cannot inflate a counter: 120 beats per minute per address.
  if (!allow(`cv:${await clientIp()}`, 120, 60_000)) return new NextResponse(null, { status: 204 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 204 });
  const { kind, id } = parsed.data;
  try {
    if (kind === "post") await exec("UPDATE sky_posts SET views = views + 1 WHERE id = ? AND status IN ('published','scheduled') AND published_at IS NOT NULL AND published_at <= NOW()", [id]);
    else await exec("UPDATE product_list SET total_views = total_views + 1, today_views = today_views + 1 WHERE id = ? AND status = 1 AND delete_flag = 0", [id]);
  } catch {
    /* counting is best effort */
  }
  return new NextResponse(null, { status: 204 });
}
