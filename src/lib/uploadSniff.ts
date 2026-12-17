// File type from the FIRST BYTES, never from the name or the browser's claimed type (both are attacker-controlled).
// Used by every upload path so a script renamed to .jpg, an HTML page sent as "image/png" or an SVG with <script> never reaches disk as such.
export type Sniffed = { mime: string; ext: string };

const ascii = (b: Buffer, from: number, to: number) => b.subarray(from, to).toString("latin1");

export function sniffFile(b: Buffer): Sniffed | null {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && ascii(b, 1, 4) === "PNG") return { mime: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (ascii(b, 0, 4) === "GIF8") return { mime: "image/gif", ext: "gif" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii(b, 0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: "video/webm", ext: "webm" };
  if (ascii(b, 4, 8) === "ftyp") {
    const brand = ascii(b, 8, 12);
    if (/^(heic|heix|hevc|hevx|mif1|msf1)$/.test(brand)) return { mime: "image/heic", ext: "heic" };
    if (brand === "qt  ") return { mime: "video/quicktime", ext: "mov" };
    return { mime: "video/mp4", ext: "mp4" };
  }
  const head = b.subarray(0, Math.min(b.length, 2048)).toString("utf8").toLowerCase();
  if (head.includes("<svg")) return { mime: "image/svg+xml", ext: "svg" };
  return null;
}

/** Strips anything active from an SVG (scripts, event handlers, foreignObject, external references, entities). */
export function sanitizeSvg(text: string): string {
  return text
    .replace(/<\?xml[^>]*\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "")
    .replace(/<script[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<script\b[^>]*\/?>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, "")
    .replace(/<(iframe|object|embed|audio|video|link|meta|animate|set)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(?:xlink:)?href\s*=\s*("\s*(?:javascript|vbscript|https?|data:text)[^"]*"|'\s*(?:javascript|vbscript|https?|data:text)[^']*')/gi, "")
    .trim();
}
