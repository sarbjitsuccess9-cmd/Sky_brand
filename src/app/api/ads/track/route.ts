import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { recordImpressions } from "@/features/ads/serve";

export const dynamic = "force-dynamic";

const Body = z.object({ refs: z.array(z.string().regex(/^[ns]-\d{1,9}$/)).min(1).max(12) });

// POST { refs: ["n-12", "s-5"] } — sent once an ad has really been on screen. Bots, repeats inside the frequency cap and the
// advertiser's own views are not counted; the price is never read from the request.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const v = Body.safeParse(body);
  if (!v.success) return NextResponse.json({ ok: false }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const existing = req.cookies.get("sky_vid")?.value;
  const vid = existing && /^[a-f0-9]{16,32}$/.test(existing) ? existing : randomBytes(12).toString("hex");
  const s = await getSession().catch(() => null);
  const counted = await recordImpressions(v.data.refs, { ip, ua: req.headers.get("user-agent") ?? "", vid, session: s ? { role: s.role, id: s.uid } : null }).catch(() => 0);
  const res = NextResponse.json({ ok: true, counted });
  if (vid !== existing) res.cookies.set("sky_vid", vid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
