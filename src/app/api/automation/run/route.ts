import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runDueJobs } from "@/features/automation/jobs";

// Scheduler endpoint. Call it every minute (cron, or `node scripts/automation-run.mjs`):
//   curl -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://your-site/api/automation/run            ← every due job
//   curl -X POST -H "x-automation-secret: $AUTOMATION_SECRET" "https://your-site/api/automation/run?job=digest.daily&force=1"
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

async function handle(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const only = url.searchParams.get("job") ?? undefined;
  const results = await runDueJobs({ only, force: url.searchParams.get("force") === "1" });
  return NextResponse.json({ ok: true, ran: results.length, results });
}
export const POST = handle;
export const GET = handle;
