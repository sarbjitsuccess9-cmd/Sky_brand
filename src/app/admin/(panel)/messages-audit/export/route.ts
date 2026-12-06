import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { exportTranscriptsCsv } from "@/features/messaging/audit";

// CSV of conversations (with the originals typed before contact details were hidden). Staff only.
export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s || s.role !== "admin") return new NextResponse("Forbidden", { status: 403 });
  const sp = req.nextUrl.searchParams;
  const csv = await exportTranscriptsCsv({ q: sp.get("q") ?? undefined, flagged: sp.get("flagged") === "1", threadId: Number(sp.get("t")) || undefined });
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="sky-messages-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
