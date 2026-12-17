// Downloads the licence-clean photos listed in images.json (Unsplash licence: free for commercial use, no permission or attribution needed;
// we still record every source in public/media/CREDITS.md and docs/MEDIA.md). Usage: node scripts/content/fetch-images.mjs [--force]
// Output: public/media/samples/<key>.jpg (900x900, products + brand shots) and public/media/editorial/<key>.jpg (1600x1000, blog heroes).
// Then run `npm run media:optimize` for the .webp copies.
import { readFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
const root = join(dirname(new URL(import.meta.url).pathname), "..", "..");
const force = process.argv.includes("--force");
const manifest = JSON.parse(readFileSync(join(root, "scripts/content/images.json"), "utf8"));
const spec = { samples: "w=900&h=900&fit=crop&crop=entropy", editorial: "w=1600&h=1000&fit=crop&crop=entropy" };
for (const [dir, items] of Object.entries(manifest)) {
  mkdirSync(join(root, "public/media", dir), { recursive: true });
  for (const [key, id] of Object.entries(items)) {
    const out = join(root, "public/media", dir, `${key}.jpg`);
    if (!force && existsSync(out) && statSync(out).size > 5000) continue;
    execFileSync("curl", ["-sSL", "--fail", "-m", "40", "-o", out, `https://images.unsplash.com/photo-${id}?${spec[dir]}&fm=jpg&q=78&auto=format`]);
    console.log("ok", dir, key, (statSync(out).size / 1024).toFixed(0) + " KB");
  }
}
