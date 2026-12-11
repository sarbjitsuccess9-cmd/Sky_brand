import { timingSafeEqual } from "node:crypto";
import { runDaily } from "@/features/seo/daily";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/seo/run — called by scripts/seo-daily.mjs (cron / Task Scheduler). Requires `Authorization: Bearer $SEO_CRON_SECRET`.
// In development with no secret set it only accepts requests from the loopback host.
export async function POST(req: Request) {
  const secret = process.env.SEO_CRON_SECRET ?? "";
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (secret) {
    const a = Buffer.from(given), b = Buffer.from(secret);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return Response.json({ error: "unauthorized" }, { status: 401 });
  } else if (env.isProd || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.get("host") ?? "")) {
    return Response.json({ error: "SEO_CRON_SECRET is not set" }, { status: 401 });
  }
  const summary = await runDaily();
  return Response.json({ ok: true, summary });
}
