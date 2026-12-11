import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { recordClick } from "@/features/ads/serve";

export const dynamic = "force-dynamic";

// Every ad links here: /ads/go/n-12 (Sky Ads) or /ads/go/s-5 (Seller Hub). We count the click once (bots, repeats, bursts and the
// advertiser's own clicks are not charged), then send the visitor on. Where they go is read from the stored campaign, never from the URL.
export async function GET(req: NextRequest, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const existing = req.cookies.get("sky_vid")?.value;
  const vid = existing && /^[a-f0-9]{16,32}$/.test(existing) ? existing : randomBytes(12).toString("hex");
  const s = await getSession().catch(() => null);
  const r = await recordClick(ref, { ip, ua: req.headers.get("user-agent") ?? "", vid, session: s ? { role: s.role, id: s.uid } : null }).catch(() => ({ dest: "/" }));
  const res = NextResponse.redirect(new URL(r.dest, req.url), 302);
  res.headers.set("Referrer-Policy", "no-referrer-when-downgrade");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (vid !== existing) res.cookies.set("sky_vid", vid, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
