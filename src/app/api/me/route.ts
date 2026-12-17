import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

// GET /api/me — who is signed in, for the header of the (cached, shared) public pages. Never cached: it answers per cookie.
export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  return NextResponse.json(
    { session: s ? { role: s.role, name: s.name, email: s.email } : null },
    { headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" } },
  );
}
