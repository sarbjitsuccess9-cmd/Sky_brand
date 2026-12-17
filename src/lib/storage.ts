import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { env } from "./env";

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
  const ext = ALLOWED[file.type];
  if (!ext) throw new UploadError("Upload a JPG, PNG, WebP, GIF, SVG, HEIC or PDF file.");
  if (file.size > MAX_BYTES) throw new UploadError("Files must be 10 MB or smaller.");

  const safeFolder = folder.replace(/[^a-z0-9/_-]/gi, "").replace(/^\/+|\/+$/g, "") || "misc";
  const month = new Date().toISOString().slice(0, 7).replace("-", "");
  const dir = path.join(uploadRoot(), safeFolder, month);
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(10).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${safeFolder}/${month}/${name}`;
}
