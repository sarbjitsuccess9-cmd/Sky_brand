// Generates every icon / favicon / splash from the two brand sources in scripts/native/source/:
//   icon-round.png  (round "S"  → favicon, small marks)      app-icon.png (rounded square "Sky" → app logo)
// Brand gradient: #004099 → #24B2FF.   node scripts/native/make-icons.mjs     (needs `sharp`, a devDependency)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..", "..");
const SRC = (f) => path.join(import.meta.dirname, "source", f);
const I = (f) => path.join(root, "public/icons", f);
const A = (f) => path.join(root, "capacitor/assets", f);
const B = (f) => path.join(root, "public/media/brand", f);
const DEEP = "#004099", BRIGHT = "#24B2FF", NIGHT = "#070b16";

/** The supplied PNGs have an opaque white corner area — flood-fill it from the corners into transparency. */
async function cutOut(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const whiteish = (i) => data[i] > 238 && data[i + 1] > 238 && data[i + 2] > 238;
  const seen = new Uint8Array(w * h);
  const stack = [0, w - 1, (h - 1) * w, h * w - 1];
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    const i = p * 4;
    if (!whiteish(i)) continue;
    seen[p] = 1;
    data[i + 3] = 0;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  // soften the 1px fringe: pixels touching transparency get half alpha
  const out = Buffer.from(data);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x, i = p * 4;
    if (data[i + 3] === 0) continue;
    if (data[i - 1] === 0 || data[i + 7] === 0 || data[(p - w) * 4 + 3] === 0 || data[(p + w) * 4 + 3] === 0) out[i + 3] = 140;
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
const gradient = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${DEEP}"/><stop offset="1" stop-color="${BRIGHT}"/></linearGradient></defs><rect width="${size}" height="${size}" fill="url(#g)"/></svg>`);
const write = async (file, pipeline) => { await mkdir(path.dirname(file), { recursive: true }); await pipeline.toFile(file); console.log("wrote", path.relative(root, file)); };

const round = await cutOut(SRC("icon-round.png"));
const tile = await cutOut(SRC("app-icon.png"));
const resize = (buf, s) => sharp(buf).resize(s, s, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
const onGradient = async (size, scale) => {
  const inner = Math.round(size * scale);
  const top = await resize(tile, inner).png().toBuffer();
  return sharp(gradient(size)).composite([{ input: top, gravity: "centre" }]).png();
};

// favicon + small marks (round S)
for (const s of [16, 32, 48, 64, 96, 180, 192, 256, 512]) await write(path.join(root, "public/icons", `round-${s}.png`), resize(round, s).png());
await write(B("mark-round.png"), resize(round, 256).png());
await write(B("mark-round.webp"), resize(round, 256).webp({ quality: 92 }));
await write(B("app-icon.png"), resize(tile, 512).png());
await write(B("app-icon.webp"), resize(tile, 512).webp({ quality: 92 }));
// .ico (PNG-in-ICO: 16/32/48)
const ico = async (sizes) => {
  const imgs = await Promise.all(sizes.map((s) => resize(round, s).png().toBuffer()));
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4);
  let offset = 6 + 16 * imgs.length; const dirs = [];
  imgs.forEach((b, i) => { const d = Buffer.alloc(16); d[0] = sizes[i] % 256; d[1] = sizes[i] % 256; d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6); d.writeUInt32LE(b.length, 8); d.writeUInt32LE(offset, 12); offset += b.length; dirs.push(d); });
  return Buffer.concat([head, ...dirs, ...imgs]);
};
await writeFile(path.join(root, "public/favicon.ico"), await ico([16, 32, 48]));
await mkdir(path.join(root, "src/app"), { recursive: true });
await writeFile(path.join(root, "src/app/favicon.ico"), await ico([16, 32, 48]));
console.log("wrote favicon.ico");
// SVG wrapper so every existing "/media/brand/mark.svg" reference shows the new round mark
const b64 = (await resize(round, 192).png().toBuffer()).toString("base64");
await writeFile(B("mark.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="192" height="192"><image width="192" height="192" href="data:image/png;base64,${b64}"/></svg>\n`);

// white "Sky" glyph only (alpha from whiteness) so full-bleed icons get no tile-in-tile seam
const glyphOnly = async (size) => {
  const { data, info } = await sharp(tile).resize(1024, 1024).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.alloc(info.width * info.height * 4);
  for (let p = 0; p < info.width * info.height; p++) {
    const i = p * 4, white = Math.min(data[i], data[i + 1], data[i + 2]);
    const a = data[i + 3] === 0 ? 0 : Math.max(0, Math.min(255, (white - 150) * 2.4));
    px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = a;
  }
  return sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(size, size).png().toBuffer();
};
const fullBleed = async (size, scale) =>
  sharp(gradient(size)).composite([{ input: await glyphOnly(Math.round(size * scale)), gravity: "centre" }]).png();

// PWA / app icons (rounded-square "Sky")
await write(I("icon-192.png"), resize(tile, 192).png());
await write(I("icon-512.png"), resize(tile, 512).png());
await write(I("maskable-192.png"), await fullBleed(192, 0.74));
await write(I("maskable-512.png"), await fullBleed(512, 0.74));
await write(I("apple-touch-icon.png"), await fullBleed(180, 0.9)); // iOS rounds the corners itself
// Capacitor inputs
await write(A("icon-only.png"), await fullBleed(1024, 0.9));
await write(A("icon-background.png"), sharp(gradient(1024)).png());
// adaptive foreground: only the white glyph, inside the safe zone
await write(A("icon-foreground.png"), sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: await glyphOnly(680), gravity: "centre" }]).png());
const splash = async (file, bg) => {
  const t = await resize(tile, 560).png().toBuffer();
  await write(file, sharp({ create: { width: 2732, height: 2732, channels: 3, background: bg } }).composite([{ input: t, gravity: "centre" }]).png());
};
await splash(A("splash.png"), DEEP);
await splash(A("splash-dark.png"), NIGHT);
await writeFile(path.join(root, "public/icons/README.txt"), "Generated by scripts/native/make-icons.mjs from scripts/native/source/{icon-round,app-icon}.png. Re-run `npm run native:icons` after changing the sources.\n");
