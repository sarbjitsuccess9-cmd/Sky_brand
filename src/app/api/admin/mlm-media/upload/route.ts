import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { can } from "@/features/admin/access";
import { sameOrigin } from "@/lib/origin";
import { sniffFile } from "@/lib/uploadSniff";
import { uploadRoot } from "@/lib/storage";

// Staff-only upload for dashboard videos (mp4/webm/mov, up to 150 MB) and ad pictures. Returns { url } under /mlm-media/.
const KINDS: Record<string, { ext: string; max: number }> = {
  "video/mp4": { ext: "mp4", max: 150 * 1024 * 1024 },
  "video/webm": { ext: "webm", max: 150 * 1024 * 1024 },
  "video/quicktime": { ext: "mov", max: 150 * 1024 * 1024 },
  "image/jpeg": { ext: "jpg", max: 10 * 1024 * 1024 },
  "image/png": { ext: "png", max: 10 * 1024 * 1024 },
  "image/webp": { ext: "webp", max: 10 * 1024 * 1024 },
  "image/gif": { ext: "gif", max: 10 * 1024 * 1024 },
};

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Cross-site uploads are not allowed." }, { status: 403 });
  const s = await getSession();
  if (!s || s.role !== "admin" || !(await can("network", "edit"))) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Upload failed. The file may be too large." }, { status: 400 });
  }
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose a file first." }, { status: 400 });
  const k = KINDS[file.type];
  if (!k) return NextResponse.json({ error: "Use an MP4, WebM or MOV video, or a JPG, PNG, WebP or GIF picture." }, { status: 400 });
  if (file.size > k.max) return NextResponse.json({ error: `That file is over ${k.max / 1024 / 1024} MB.` }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const real = sniffFile(bytes); // the claimed type is only a hint — the file's own first bytes decide
  if (!real || (real.ext !== k.ext && !(k.ext === "mov" && real.ext === "mp4"))) return NextResponse.json({ error: "That file isn't really the type it says it is." }, { status: 400 });
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  const dir = path.join(uploadRoot(), "mlm-media", month);
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(10).toString("hex")}.${k.ext}`;
  await writeFile(path.join(dir, name), bytes);
  return NextResponse.json({ url: `/mlm-media/${month}/${name}` });
}
