import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { env } from "./env";
import { sanitizeSvg, sniffFile } from "./uploadSniff";

// Saves an uploaded File to disk and returns its public URL (/uploads/...).
// Swap this one file for S3/R2 later — callers only see the returned URL.

const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/heic": "heic",
  "application/pdf": "pdf",
};
const MAX_BYTES = 10 * 1024 * 1024;

export class UploadError extends Error {}

export function uploadRoot() {
  return path.resolve(process.cwd(), env.uploadDir);
}

/** Root of everything the app writes outside /uploads (env STORAGE_DIR, default ./storage). */
export function storageRoot() {
  return path.resolve(process.cwd(), env.storageDir);
}

/** Private (never publicly served) folder: privateRoot("pro") → <STORAGE_DIR>/private/pro */
export function privateRoot(...parts: string[]) {
  return path.join(storageRoot(), "private", ...parts);
}

export async function saveUpload(file: File | null | undefined, folder: string): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (!ALLOWED[file.type]) throw new UploadError("Upload a JPG, PNG, WebP, GIF, SVG, HEIC or PDF file.");
  if (file.size > MAX_BYTES) throw new UploadError("Files must be 10 MB or smaller.");
  // The real type comes from the file's own first bytes. The browser's claimed type and the file name are never trusted:
  // the stored name gets its extension from what the file IS, so a script or HTML page can never be saved as (or served as) something else.
  let buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffFile(buf);
  if (!kind || !Object.values(ALLOWED).includes(kind.ext)) throw new UploadError("That file doesn't look like a JPG, PNG, WebP, GIF, SVG, HEIC or PDF. Please check it and try again.");
  if (kind.mime === "image/svg+xml") {
    buf = Buffer.from(sanitizeSvg(buf.toString("utf8")), "utf8");
    if (!buf.toString("utf8", 0, 4096).toLowerCase().includes("<svg")) throw new UploadError("That SVG could not be read.");
  }
  const safeFolder = folder.replace(/[^a-z0-9/_-]/gi, "").replace(/\.\.+/g, "").replace(/^\/+|\/+$/g, "") || "misc";
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  const dir = path.join(uploadRoot(), safeFolder, month);
  const name = `${randomBytes(10).toString("hex")}.${kind.ext}`;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), buf);
  } catch (e) {
    // The visitor gets a plain message (never a path); the real reason goes to the server log so it can be fixed.
    const code = (e as NodeJS.ErrnoException)?.code ?? "unknown";
    console.error(`[upload] could not write to ${dir}: ${code}`, e);
    throw new UploadError(
      code === "EACCES" || code === "EPERM" || code === "EROFS" || code === "ENOENT"
        ? "Photos can't be stored on the server right now: the uploads folder isn't writable. Please tell support, it is a server setting, not your photo."
        : code === "ENOSPC"
          ? "The server is out of storage space, so the photo couldn't be saved. Please tell support."
          : "The server couldn't save that photo. Please try again in a moment.",
    );
  }
  return `/uploads/${safeFolder}/${month}/${name}`;
}

/** For the Security centre / health checks: can the app really write into the uploads folder? Cleans up after itself. */
export async function uploadsWritable(): Promise<{ ok: boolean; detail: string }> {
  const probe = path.join(uploadRoot(), `.probe-${randomBytes(4).toString("hex")}`);
  try {
    await mkdir(uploadRoot(), { recursive: true });
    await writeFile(probe, "ok");
    await (await import("node:fs/promises")).unlink(probe);
    return { ok: true, detail: "The uploads folder accepts new files." };
  } catch (e) {
    return { ok: false, detail: `Cannot write to the uploads folder (${(e as NodeJS.ErrnoException)?.code ?? "error"}).` };
  }
}
