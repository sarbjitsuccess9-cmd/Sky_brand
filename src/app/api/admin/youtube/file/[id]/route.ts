import { createWriteStream } from "node:fs";
import { mkdir, open, unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextResponse } from "next/server";
import { exec } from "@/lib/db";
import { sameOrigin } from "@/lib/origin";
import { getSession } from "@/lib/session";
import { getStaffAccess, hasPerm } from "@/features/admin/rbac";
import { privateRoot } from "@/lib/storage";
import { sniffFile } from "@/lib/uploadSniff";
import { getChannel, getVideo } from "@/features/youtube/queries";
import { publishInBackground } from "@/features/youtube/publish";

// Streams the video file to private storage (never into memory), checks what it really is, then queues it for YouTube.
export const dynamic = "force-dynamic";
const MAX = (Number(process.env.YOUTUBE_MAX_MB) || 512) * 1024 * 1024;

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, message: "Blocked: request came from another site." }, { status: 403 });
  const s = await getSession();
  const a = s?.role === "admin" ? await getStaffAccess() : null;
  if (!a || a.status !== "active" || (a.gate && !a.gate.ok) || a.mustReset || !hasPerm(a, "youtube", "edit")) return NextResponse.json({ ok: false, message: "Not allowed." }, { status: 403 });

  const id = Number((await ctx.params).id);
  const v = Number.isInteger(id) ? await getVideo(id) : null;
  if (!v || v.status !== "draft") return NextResponse.json({ ok: false, message: "That video is not waiting for a file." }, { status: 409 });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (!req.body || !declared) return NextResponse.json({ ok: false, message: "No file received." }, { status: 400 });
  if (declared > MAX) return NextResponse.json({ ok: false, message: `Files must be ${Math.round(MAX / 1048576)} MB or smaller.` }, { status: 413 });

  const dir = privateRoot("videos");
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${id}-${randomBytes(8).toString("hex")}.part`);
  let size = 0;
  const counter = new Transform({ transform(chunk: Buffer, _e, cb) { size += chunk.length; cb(size > MAX ? new Error("too big") : null, chunk); } });
  try {
    await pipeline(Readable.fromWeb(req.body as never), counter, createWriteStream(tmp, { mode: 0o600 }));
  } catch {
    await unlink(tmp).catch(() => {});
    return NextResponse.json({ ok: false, message: "The upload was interrupted or too large. Please try again." }, { status: 400 });
  }
  const fh = await open(tmp, "r");
  const head = Buffer.alloc(2048);
  await fh.read(head, 0, 2048, 0);
  await fh.close();
  const kind = sniffFile(head.subarray(0, Math.min(2048, size)));
  if (!kind || !kind.mime.startsWith("video/")) {
    await unlink(tmp).catch(() => {});
    return NextResponse.json({ ok: false, message: "That doesn't look like an MP4, MOV or WebM video." }, { status: 415 });
  }
  const finalPath = tmp.replace(/\.part$/, `.${kind.ext}`);
  const { rename } = await import("node:fs/promises");
  await rename(tmp, finalPath);
  await exec("UPDATE sky_videos SET file_path = ?, file_size = ?, mime = ?, status = 'queued', error = NULL WHERE id = ? AND status = 'draft'", [finalPath, size, kind.mime, id]);
  const connected = Boolean(await getChannel());
  if (connected) publishInBackground(id);
  return NextResponse.json({ ok: true, message: connected ? "Received. Sending to YouTube now." : "Received. Connect the YouTube channel to send it.", connected });
}
