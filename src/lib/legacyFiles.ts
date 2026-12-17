import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", jfif: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", svg: "image/svg+xml", heic: "image/heic", pdf: "application/pdf", mp4: "video/mp4",
};

/** Reads root/<parts> safely (no path traversal). Returns null when missing. */
export async function readPublicFile(root: string, parts: string[]): Promise<Response | null> {
  if (!root) return null;
  const base = path.resolve(root);
  let file: string;
  try {
    file = path.resolve(base, ...parts.map((p) => decodeURIComponent(p)));
  } catch {
    return null; // malformed %-escape: not a file
  }
  if (parts.some((p) => p.includes("\0") || p.includes("%00")) || !file.startsWith(base + path.sep)) return null;
  try {
    const data = await readFile(file);
    const ext = path.extname(file).slice(1).toLowerCase();
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        ...(ext === "svg" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
        ...(ext === "pdf" || ext === "svg" ? { "Content-Disposition": "inline" } : {}),
      },
    });
  } catch {
    return null;
  }
}

export function placeholderResponse(): Response {
  return new Response(null, { status: 307, headers: { Location: "/media/brand/placeholder.svg", "Cache-Control": "public, max-age=3600" } });
}
