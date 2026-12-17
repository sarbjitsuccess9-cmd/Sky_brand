import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { privateRoot } from "@/lib/storage";
import { ALLOWED_EXT, MAX_FILE_BYTES } from "./types";

// Case papers live OUTSIDE the public /uploads folder (storage/private/doccases/<case>/…) and are only served by /api/docmgmt/file/[id]
// after an ownership / permission check. Swap this one file for S3 later — callers only see the stored key.
export class DocFileError extends Error {}
const root = () => privateRoot("doccases");

export async function saveCaseFile(file: File | null | undefined, caseId: number) {
  if (!file || typeof file === "string" || file.size === 0) throw new DocFileError("Choose a file to upload.");
  if (file.size > MAX_FILE_BYTES) throw new DocFileError("Files must be 15 MB or smaller.");
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const mime = ALLOWED_EXT[ext];
  if (!mime) throw new DocFileError("Upload a PDF, image, Word, Excel, CSV, text or zip file.");
  const buf = Buffer.from(await file.arrayBuffer());
  const dir = path.join(root(), String(caseId));
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), buf);
  return {
    stored: path.posix.join(String(caseId), name),
    name: file.name.replace(/[^\w.\- ]/g, "_").slice(0, 190) || `file.${ext}`,
    mime, size: buf.length, sha256: createHash("sha256").update(buf).digest("hex"),
  };
}
export async function readCaseFile(stored: string): Promise<Buffer | null> {
  const full = path.resolve(root(), stored);
  if (!full.startsWith(root() + path.sep)) return null; // no path tricks
  try { return await readFile(full); } catch { return null; }
}
export async function removeCaseFile(stored: string) {
  const full = path.resolve(root(), stored);
  if (!full.startsWith(root() + path.sep)) return;
  try { await unlink(full); } catch { /* already gone */ }
}
