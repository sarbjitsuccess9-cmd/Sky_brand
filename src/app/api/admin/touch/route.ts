import { NextResponse, type NextRequest } from "next/server";
import { sameOrigin } from "@/lib/origin";
import { STAFF_IDLE_SECONDS, getSession, touchActivity } from "@/lib/session";

// The staff console calls this while someone is really using it (mouse / keys / touch, at most once a minute — never from background
// polling), which keeps the idle timer (ADMIN_IDLE_MINUTES, default 30) from running out. A session that already lapsed stays lapsed: 401.
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  const s = await getSession();
  if (!s || s.role !== "admin") return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  await touchActivity();
  return NextResponse.json({ ok: true, idleSeconds: STAFF_IDLE_SECONDS }, { headers: noStore });
}
