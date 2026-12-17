import list from "./mediaWebp.json";

// Photos under /media that have a lighter .webp copy (written by `npm run media:optimize`). Browsers that can show WebP get the copy,
// everything else keeps the JPEG. A photo that is not listed (or was added after the last run) is simply served as the JPEG.
const have = new Set<string>(list);

/** "/media/hero/x.jpg" → "/media/hero/x.webp" when that copy exists, else null. */
export function webpOf(url: string | null | undefined): string | null {
  return url && have.has(url) ? url.slice(0, -4) + ".webp" : null;
}

/** 64×64 crop for the little hero slide buttons ("/media/hero/x.jpg" → "/media/hero/thumbs/x.webp"), else the picture itself. */
export function heroThumb(url: string): string {
  const m = /^\/media\/hero\/([^/]+)\.jpg$/.exec(url);
  return m && have.has(url) ? `/media/hero/thumbs/${m[1]}.webp` : url;
}
