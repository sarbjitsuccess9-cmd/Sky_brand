import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runNotificationSweep } from "@/features/notifications/sweep";

// Cron endpoint: plan / webinar reminders, scheduled broadcasts, quiet-hour releases, digests, clean-up.
//   curl -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://your-site/api/notifications/sweep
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
  return NextResponse.json({ ok: true, ...(await runNotificationSweep()) });
}
