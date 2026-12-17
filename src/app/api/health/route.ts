import { NextResponse } from "next/server";
import { one } from "@/lib/db";

// Liveness + database check for load balancers, Docker and uptime monitors. Reveals nothing about the setup.
//   GET /api/health        → 200 {"ok":true,"db":true,...}   or 503 when the database does not answer
//   GET /api/health?db=0   → process-only check (no database call)
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const noStore = { "cache-control": "no-store" };
  const base = { uptime: Math.round(process.uptime()), rssMb: Math.round(process.memoryUsage().rss / 1048576) };
  if (new URL(req.url).searchParams.get("db") === "0") return NextResponse.json({ ok: true, ...base }, { headers: noStore });
  const t0 = Date.now();
  try {
    await one("SELECT 1 AS ok");
    return NextResponse.json({ ok: true, db: true, dbMs: Date.now() - t0, ...base }, { headers: noStore });
  } catch {
    return NextResponse.json({ ok: false, db: false, ...base }, { status: 503, headers: noStore });
  }
}
