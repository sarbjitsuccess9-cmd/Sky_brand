// Copies the PDF designer's offline assets into public/: the pdfjs worker + data, and the bundled fonts (woff).
//   node scripts/pdf-assets.mjs        (run again after upgrading pdfjs-dist or the @fontsource packages)
// The editor loads pdfjs from /pdfjs/* and fonts from /pdf-fonts/*, so it works with no internet.
import { cpSync, copyFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const nm = (p) => path.join(root, "node_modules", p);
const pub = (p) => path.join(root, "public", p);

mkdirSync(pub("pdfjs"), { recursive: true });
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"]) copyFileSync(nm(`pdfjs-dist/legacy/build/${f}`), pub(`pdfjs/${f}`));
// public/pdfjs/loader.mjs is ours (checked in) — it imports pdf.min.mjs and registers the worker.
cpSync(nm("pdfjs-dist/standard_fonts"), pub("pdfjs/standard_fonts"), { recursive: true });
cpSync(nm("pdfjs-dist/cmaps"), pub("pdfjs/cmaps"), { recursive: true });

mkdirSync(pub("pdf-fonts"), { recursive: true });
const families = {
  inter: { latin: ["400-normal", "400-italic", "700-normal", "700-italic"] },
  poppins: { latin: ["400-normal", "400-italic", "700-normal", "700-italic"] },
  montserrat: { latin: ["400-normal", "400-italic", "700-normal", "700-italic"] },
  "playfair-display": { latin: ["400-normal", "400-italic", "700-normal", "700-italic"] },
  lora: { latin: ["400-normal", "400-italic", "700-normal", "700-italic"] },
  "dancing-script": { latin: ["400-normal", "700-normal"] },
};
let n = 0;
for (const [fam, { latin }] of Object.entries(families)) {
  for (const v of latin) { copyFileSync(nm(`@fontsource/${fam}/files/${fam}-latin-${v}.woff`), pub(`pdf-fonts/${fam}-latin-${v}.woff`)); n++; }
  for (const v of ["400-normal", "700-normal"]) { copyFileSync(nm(`@fontsource/${fam}/files/${fam}-latin-ext-${v}.woff`), pub(`pdf-fonts/${fam}-ext-${v}.woff`)); n++; }
}
for (const v of ["400-normal", "700-normal"]) {
  const src = nm(`@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-${v}.woff`);
  if (existsSync(src)) { copyFileSync(src, pub(`pdf-fonts/noto-devanagari-${v}.woff`)); n++; }
}
console.log(`pdf-assets: pdfjs + ${n} font files copied to public/`);
