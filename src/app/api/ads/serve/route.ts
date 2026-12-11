import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { getAds, isBot, visitorHash } from "@/features/ads/serve";

export const dynamic = "force-dynamic";

// GET /api/ads/serve?slot=category_top&q=desk+lamp&cat=12&state=maharashtra&city=pune&terms=…
// Returns the labelled ads for one place on a page. Never throws: no ads = an empty list. <AdSlot/> calls this in the browser so
// cached pages can still show ads that are targeted to the person looking.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slot = (sp.get("slot") ?? "").slice(0, 40);
  const ua = req.headers.get("user-agent") ?? "";
  const empty = NextResponse.json({ ads: [] }, { headers: { "Cache-Control": "no-store" } });
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(slot) || isBot(ua)) return empty;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const existing = req.cookies.get("sky_vid")?.value;
  const vid = existing && /^[a-f0-9]{16,32}$/.test(existing) ? existing : randomBytes(12).toString("hex");
  const s = await getSession().catch(() => null);
  const ads = await getAds(slot, {
    query: sp.get("q")?.slice(0, 160) || undefined,
    terms: sp.get("terms")?.slice(0, 300) || undefined,
    categoryId: Number(sp.get("cat")) || undefined,
    state: sp.get("state")?.slice(0, 60) || undefined,
    city: sp.get("city")?.slice(0, 60) || undefined,
    viewer: s ? { role: s.role, id: s.uid } : { role: "guest" },
    visitor: visitorHash(vid, ip, ua),
  });
  const res = NextResponse.json({ ads }, { headers: { "Cache-Control": "no-store" } });
  if (vid !== existing) res.cookies.set("sky_vid", vid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
