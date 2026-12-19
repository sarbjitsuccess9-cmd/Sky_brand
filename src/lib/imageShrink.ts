"use client";

// Phone photos are 4–12 MB. Before they are sent, each is scaled so its longest side is at most `maxEdge` px and re-encoded
// (JPEG stays JPEG, PNG becomes WebP so transparency survives). That keeps a form with several photos far below the server's
// request limit and any firewall size rule, and makes the page load faster for buyers. Anything that can't be read here
// (HEIC in some browsers, odd formats) is returned untouched and the server still checks it. Never throws.
export async function shrinkImage(file: File, maxEdge = 2000, quality = 0.82): Promise<File> {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600 * 1024 || typeof createImageBitmap !== "function") return file;
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
    if (!blob || blob.size >= file.size) return file; // never make it worse
    const ext = type === "image/jpeg" ? "jpg" : "webp";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + ext, { type, lastModified: Date.now() });
  } catch {
    return file;
  }
}

export const shrinkAll = (files: File[], maxEdge?: number) => Promise.all(files.map((f) => shrinkImage(f, maxEdge)));
