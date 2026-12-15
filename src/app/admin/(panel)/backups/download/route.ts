import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { backupPath, verifyDownload } from "@/features/staffv2/retention";
import { settingOn } from "@/features/staffv2/settings";

export const dynamic = "force-dynamic";

/** Signed, short-lived, per-person link. Needs backups → export; with second-person approval switched on, also an approved request. */
export async function GET(req: NextRequest) {
  const s = await requirePermission("backups", "export");
  const id = verifyDownload(req.nextUrl.searchParams.get("t") ?? "", s.uid);
  if (!id) return new NextResponse("This download link is not valid any more. Open the Backups page and use a fresh one.", { status: 403 });
  const b = await one<{ file_name: string; class_key: string; deleted_at: string | null }>("SELECT file_name, class_key, deleted_at FROM sky_backups WHERE id = ?", [id]);
  if (!b || b.deleted_at) return new NextResponse("That backup no longer exists.", { status: 404 });
  if (await settingOn("dual_control")) {
    const a = await one<{ id: number }>("SELECT id FROM sky_export_requests WHERE kind = 'backup_download' AND ref = ? AND requested_by = ? AND status = 'approved' AND expires_at > NOW() ORDER BY id DESC LIMIT 1", [String(id), s.uid]);
    if (!a) return new NextResponse("A second person has to approve this download first.", { status: 403 });
    await exec("UPDATE sky_export_requests SET status = 'used', used_at = NOW() WHERE id = ?", [a.id]);
  }
  await exec("UPDATE sky_backups SET downloads = downloads + 1 WHERE id = ?", [id]);
  await audit({ action: "backup.download", module: "backups", targetType: "backup", targetId: id, detail: b.class_key });
  return new NextResponse(Readable.toWeb(createReadStream(backupPath(b.file_name))) as ReadableStream, {
    headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="${b.file_name.replace(/[^A-Za-z0-9._-]/g, "_")}"`, "cache-control": "no-store" },
  });
}
