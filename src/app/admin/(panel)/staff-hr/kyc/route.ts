import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { one } from "@/lib/db";
import { privateRoot } from "@/lib/storage";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";

/** Staff KYC documents live in private storage and open only here, for people with staff → export. Every open is audited. */
export async function GET(req: NextRequest) {
  await requirePermission("staff", "export");
  const uid = Number(req.nextUrl.searchParams.get("u"));
  const key = (req.nextUrl.searchParams.get("k") ?? "").slice(0, 30);
  const r = await one<{ doc_file: string | null; doc_name: string | null }>("SELECT doc_file, doc_name FROM sky_staff_onboarding WHERE user_id = ? AND item_key = ?", [uid, key]);
  if (!r?.doc_file) return new NextResponse("No document.", { status: 404 });
  const buf = await readFile(path.join(privateRoot("staff-kyc"), path.basename(r.doc_file))).catch(() => null);
  if (!buf) return new NextResponse("File missing.", { status: 404 });
  await audit({ action: "staff.kyc_view", module: "staff", targetType: "staff", targetId: uid, detail: key });
  const ext = r.doc_file.split(".").pop();
  return new NextResponse(new Uint8Array(buf), { headers: { "content-type": ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg", "content-disposition": `inline; filename="${(r.doc_name ?? r.doc_file).replace(/[^A-Za-z0-9._-]/g, "_")}"`, "cache-control": "private, no-store" } });
}
