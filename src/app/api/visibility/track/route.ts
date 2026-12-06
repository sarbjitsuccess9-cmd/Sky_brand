import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { TrackBody, trackEvents } from "@/features/visibility/track";

export const dynamic = "force-dynamic";

// POST { events: [{ t: "view", kind, id } | { t: "imp", hid } | { t: "clk", hid }] } — sent with sendBeacon by <TrackView/> and <Promoted/>.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const v = TrackBody.safeParse(body);
  if (!v.success) return NextResponse.json({ ok: false }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const existing = req.cookies.get("sky_vid")?.value;
  const vid = existing && /^[a-f0-9]{16,32}$/.test(existing) ? existing : randomBytes(12).toString("hex");
  const counted = await trackEvents(v.data.events, { ip, ua: req.headers.get("user-agent") ?? "", vid }).catch(() => 0);
  const res = NextResponse.json({ ok: true, counted });
  if (vid !== existing) res.cookies.set("sky_vid", vid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
