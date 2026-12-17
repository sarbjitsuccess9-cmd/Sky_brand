// Makes the lighter copies of the photos in public/media that the site prefers when the browser can show them:
//   • <name>.webp next to every <name>.jpg (same pixels, ~30% fewer bytes) — used by <Img> / <picture> in src/components/ui/Bits.tsx
//   • hero/thumbs/<name>.webp — 64×64 crops for the little slide buttons under the home hero (they used to download the full 1920px photo)
// Idempotent: skips files that are already up to date. Run after adding or swapping a photo:   npm run media:optimize
// The originals are never touched; delete a .webp to go back to the JPEG for that photo.
import { readdir, stat, mkdir, writeFile } from "node:fs/promises";
import { join, extname, basename } from "node:path";
import sharp from "sharp";

const ROOT = new URL("../public/media/", import.meta.url).pathname;
const QUALITY = 80;
let made = 0, kept = 0, saved = 0;
const have = []; // every /media/…jpg that has a .webp copy → src/lib/mediaWebp.json (the site only offers a WebP that exists)

async function newer(a, b) {
  try { return (await stat(a)).mtimeMs >= (await stat(b)).mtimeMs; } catch { return false; }
}
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "thumbs") await walk(p); continue; }
    if (extname(e.name).toLowerCase() !== ".jpg") continue;
    const out = p.slice(0, -4) + ".webp";
    const url = "/media/" + p.slice(ROOT.length).split("\\").join("/");
    if (await newer(out, p)) { kept++; have.push(url); continue; }
    const buf = await sharp(p).webp({ quality: QUALITY, effort: 5 }).toBuffer();
    const orig = (await stat(p)).size;
    if (buf.length > orig * 0.9) { kept++; continue; } // not worth a second file
    await writeFile(out, buf);
    have.push(url);
    made++; saved += orig - buf.length;
  }
}
await walk(ROOT);

const heroDir = join(ROOT, "hero");
await mkdir(join(heroDir, "thumbs"), { recursive: true });
for (const f of await readdir(heroDir)) {
  if (extname(f).toLowerCase() !== ".jpg") continue;
  const out = join(heroDir, "thumbs", basename(f, ".jpg") + ".webp");
  if (await newer(out, join(heroDir, f))) continue;
  await sharp(join(heroDir, f)).resize(64, 64, { fit: "cover", position: "centre" }).webp({ quality: 78 }).toFile(out);
  made++;
}
have.sort();
await writeFile(new URL("../src/lib/mediaWebp.json", import.meta.url), JSON.stringify(have, null, 0) + "\n");
console.log(`media:optimize — ${made} written, ${kept} already fine, ${(saved / 1024).toFixed(0)} KB saved on the JPEG→WebP copies`);
