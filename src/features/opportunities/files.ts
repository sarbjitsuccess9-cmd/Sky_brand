import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { privateRoot } from "@/lib/storage";

// CVs live OUTSIDE the public /uploads folder (storage/private/hiring/resumes/<job>/…) and are served only by
// /api/hiring/resume/[id] after a permission check. Types are checked by extension AND by the first bytes of the file.
export class ResumeError extends Error {}
export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const root = () => privateRoot("hiring", "resumes");

const KINDS: Record<string, { mime: string; magic: (b: Buffer) => boolean }> = {
  pdf: { mime: "application/pdf", magic: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 },
  doc: { mime: "application/msword", magic: (b) => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0 },
};

export async function saveResume(file: File | null | undefined, jobId: number) {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_RESUME_BYTES) throw new ResumeError("Your CV must be 5 MB or smaller.");
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const kind = KINDS[ext];
  if (!kind) throw new ResumeError("Upload your CV as a PDF, DOC or DOCX file.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (!kind.magic(buf)) throw new ResumeError("That file does not look like a real " + ext.toUpperCase() + ". Please export it again.");
  const dir = path.join(root(), String(jobId));
  await mkdir(dir, { recursive: true });
  const stored = `${randomBytes(14).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, stored), buf, { mode: 0o600 });
  return {
    path: path.posix.join(String(jobId), stored),
    name: file.name.replace(/[^\w.\- ]/g, "_").slice(0, 150) || `cv.${ext}`,
    mime: kind.mime,
    size: buf.length,
  };
}

export async function readResume(stored: string): Promise<Buffer | null> {
  const full = path.resolve(root(), stored);
  if (!full.startsWith(root() + path.sep)) return null; // no path tricks
  try { return await readFile(full); } catch { return null; }
}
export async function removeResume(stored: string | null | undefined) {
  if (!stored) return;
  const full = path.resolve(root(), stored);
  if (!full.startsWith(root() + path.sep)) return;
  try { await unlink(full); } catch { /* already gone */ }
}
