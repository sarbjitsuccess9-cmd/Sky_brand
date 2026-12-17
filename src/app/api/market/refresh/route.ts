import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { refreshMarket } from "@/features/market/aggregate";
import { advanceDisplay } from "@/features/market/map";
import { clearMarketCache } from "@/features/market/queries";

// Hourly cron for the Sky market chart (pages also refresh it lazily when it is older than the interval in /admin/market):
//   (add ?rebuild=1 to recompute the whole history with fresh bases)
//   curl -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://your-site/api/market/refresh
// Production requires AUTOMATION_SECRET; in development without one the call is allowed so you can try it by hand.
export const dynamic = "force-dynamic";

function allowed(req: NextRequest): boolean {
  const secret = process.env.AUTOMATION_SECRET ?? "";
  if (!secret) return !env.isProd;
  const got = req.headers.get("x-automation-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const r = await refreshMarket({ rebuild: req.nextUrl.searchParams.get("rebuild") === "1" });
  await advanceDisplay(req.nextUrl.searchParams.get("rebuild") === "1" ? { rebuildFrom: "all" } : {}).catch(() => {});
  clearMarketCache();
  return NextResponse.json(r);
}
