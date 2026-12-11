import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordTrack, type TrackIn } from "@/features/users360/track/server";

export const dynamic = "force-dynamic";

// POST /api/track — the page beacon (src/features/users360/track/Beacon.tsx).
//   { t: "pv", path, ref?, utm? }  → a page view (starts a visit when there is none)   → { ok, pv }
//   { t: "dur", pv, ms }           → how long that page stayed open
// No cookies other than `sky_sid` (visit id, 30 min), nothing when Do-Not-Track / Global Privacy Control is on.
const Body = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("pv"),
    path: z.string().max(400),
    ref: z.string().max(500).optional(),
    utm: z.object({ source: z.string().max(80).optional(), medium: z.string().max(80).optional(), campaign: z.string().max(80).optional() }).optional(),
  }),
  z.object({ t: z.literal("dur"), pv: z.number().int().positive(), ms: z.number().min(0).max(3_600_000) }),
]);

function safeDecode(v: string | null) {
  if (!v) return undefined;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const v = Body.safeParse(body);
  if (!v.success) return NextResponse.json({ ok: false }, { status: 400 });
  const h = req.headers;
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  let out: { ok: boolean; tracked: boolean; sid?: string; pv?: number };
  try {
    out = await recordTrack(
      v.data as TrackIn,
      {
        sid: req.cookies.get("sky_sid")?.value ?? null,
        ip,
        ua: h.get("user-agent") ?? "",
        dnt: h.get("dnt") === "1" || h.get("sec-gpc") === "1",
        optOut: req.cookies.get("sky_notrack")?.value === "1",
        // Country / region / city only when the host (Cloudflare, Vercel, App Engine…) already tells us; nothing is looked up.
        geo: {
          country: h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country") ?? h.get("x-appengine-country") ?? undefined,
          region: h.get("x-vercel-ip-country-region") ?? h.get("x-appengine-region") ?? undefined,
          city: safeDecode(h.get("x-vercel-ip-city") ?? h.get("x-appengine-city")),
        },
      },
      h.get("host")?.replace(/^www\./, "") ?? null,
    );
  } catch (e) {
    console.error("[track]", (e as Error).message);
    out = { ok: false, tracked: false };
  }
  const res = NextResponse.json({ ok: out.ok, tracked: out.tracked, pv: out.pv });
  if (out.sid) res.cookies.set("sky_sid", out.sid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 60, secure: process.env.NODE_ENV === "production" });
  return res;
}
