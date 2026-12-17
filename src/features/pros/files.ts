import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { privateRoot } from "@/lib/storage";

// Private files (KYC papers, deliverables) live OUTSIDE the public /uploads folder and are only served by /api/pro/file/* after an ownership check.
const ALLOWED: Record<string, string> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "application/vnd.ms-excel": "xls", "text/plain": "txt", "text/csv": "csv", "application/zip": "zip",
};
const MAX = 15 * 1024 * 1024;
export class PrivateFileError extends Error {}

const root = () => privateRoot("pro");

export async function savePrivate(file: File | null | undefined, folder: "kyc" | "deliverables"): Promise<{ path: string; name: string; mime: string; size: number } | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  const ext = ALLOWED[file.type];
  if (!ext) throw new PrivateFileError("Upload a PDF, image, Word, Excel, text or zip file.");
  if (file.size > MAX) throw new PrivateFileError("Files must be 15 MB or smaller.");
  const dir = path.join(root(), folder, new Date().toISOString().slice(0, 7));
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return { path: path.posix.join(folder, new Date().toISOString().slice(0, 7), name), name: file.name.replace(/[^\w.\- ]/g, "_").slice(0, 190), mime: file.type, size: file.size };
}

export async function readPrivate(stored: string): Promise<Buffer | null> {
  const full = path.resolve(root(), stored);
  if (!full.startsWith(root() + path.sep)) return null; // no path tricks
  try { return await readFile(full); } catch { return null; }
}
