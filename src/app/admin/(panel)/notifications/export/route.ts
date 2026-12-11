import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { exportLog } from "@/features/notifications/admin/queries";

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

// Delivery log as CSV (same filters as the Log tab). Staff with "messages → export" only.
export async function GET(req: NextRequest) {
  await requirePermission("messages", "export");
  const sp = req.nextUrl.searchParams;
  const rows = await exportLog({ status: sp.get("status") || undefined, channel: sp.get("channel") || undefined, topic: sp.get("topic") || undefined, q: sp.get("q") || undefined, broadcast: Number(sp.get("broadcast")) || undefined });
  const head = ["id", "when", "role", "user_id", "channel", "topic", "status", "title", "reason", "broadcast_id", "notification_id"];
  const csv = [head.join(",")].concat(rows.map((r) => [r.id, r.created_at, r.user_role, r.user_id, r.channel, r.topic, r.status, r.title, r.reason, r.broadcast_id, r.notification_id].map(cell).join(","))).join("\n");
  await audit({ action: "notification.log.export", module: "messages", detail: `Exported ${rows.length} delivery rows` });
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="notifications-log-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
