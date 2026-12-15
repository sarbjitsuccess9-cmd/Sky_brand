import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";

// CSV of one recorded staff channel (oversight). Needs staff → export; every download is audited.
export async function GET(req: NextRequest) {
  await requirePermission("staff", "export");
  const id = Number(req.nextUrl.searchParams.get("c"));
  const rows = await query<{ id: number; created_at: string; who: string | null; kind: string; body: string }>(
    "SELECT m.id, m.created_at, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS who, m.kind, m.body FROM sky_staff_messages m LEFT JOIN users u ON u.id = m.sender_id WHERE m.channel_id = ? ORDER BY m.id", [id]);
  const esc = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  await audit({ action: "teamchat.export", module: "staff", targetType: "channel", targetId: id, detail: `${rows.length} messages` });
  return new NextResponse(["id,time,from,kind,message", ...rows.map((r) => [r.id, r.created_at, esc(r.who), r.kind, esc(r.body)].join(","))].join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="staff-chat-${id}.csv"` } });
}
