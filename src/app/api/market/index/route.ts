import { NextResponse, type NextRequest } from "next/server";
import { flag } from "@/features/admin/flags";
import { marketSnapshot } from "@/features/market/queries";
import { DAY, DISCLAIMER } from "@/features/market/shared";

// Public, cacheable read of the activity index (the line users see). No cookies, no per-user data — a CDN may keep it for a minute.
//   GET /api/market/index?days=7   →   { at, value, chg24, chg7, disclaimer, points: [[hourMs, value], …] }
export const dynamic = "force-dynamic"; // reads the live switch + snapshot; caching is done with the headers below

export async function GET(req: NextRequest) {
  const days = Math.min(90, Math.max(1, Math.round(Number(req.nextUrl.searchParams.get("days")) || 7)));
  if (!(await flag("market_chart")) || !(await flag("market_chart_public", true))) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "public, max-age=30" } });
  const s = await marketSnapshot();
  const last = s.points[s.points.length - 1];
  const etag = `W/"mk-${last?.t ?? 0}-${Math.round((last?.v ?? 0) * 100)}-${days}"`;
  const headers = { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300", ETag: etag };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  const from = last ? last.t - days * DAY : 0;
  return NextResponse.json(
    { at: s.at, value: s.index?.value ?? null, chg24: s.index?.chg24 ?? null, chg7: s.index?.chg7 ?? null, disclaimer: DISCLAIMER, points: s.points.filter((p) => p.t >= from).map((p) => [p.t, Math.round(p.v * 100) / 100]) },
    { headers },
  );
}
