import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { MOTIFS, motifHero } from "@/features/occasions/art/motifs";

// GET /api/occasions/icon/<motif>?size=32|64|180|192|512 — the round "S" mark with the day's small badge in its corner (PNG).
// Used for the favicon / in-app icon on an occasion day. The motif key is checked against the registry, so nothing else is read.
export const runtime = "nodejs";
const SIZES = [32, 48, 64, 96, 128, 180, 192, 256, 512];
let base: Buffer | null = null;

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const asked = Number(new URL(req.url).searchParams.get("size"));
  const size = SIZES.includes(asked) ? asked : 192;
  base ??= await readFile(path.join(process.cwd(), "public/media/brand/mark-round.png"));
  let img = sharp(base).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const known = Object.prototype.hasOwnProperty.call(MOTIFS, slug);
  if (known) {
    const d = Math.round(size * (size <= 48 ? 0.58 : 0.46)); // the badge is larger on tiny favicons so it still reads
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}" viewBox="-17 -17 34 34"><circle r="16" fill="#fff" stroke="rgba(0,30,90,.18)" stroke-width="1"/><g transform="scale(.68)">${motifHero(slug, { dark: false, year: new Date().getFullYear() })}</g></svg>`;
    img = img.composite([{ input: Buffer.from(svg), left: size - d, top: size - d }]);
  }
  const png = await img.png({ compressionLevel: 9 }).toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": known ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" : "public, max-age=300" },
  });
}
