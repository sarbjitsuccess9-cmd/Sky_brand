// Loads pdf.js (copied into /public by scripts/pdf-assets.mjs) so the PDF designer works offline and outside the bundler.
import * as lib from "./pdf.min.mjs";
lib.GlobalWorkerOptions.workerSrc = new URL("./pdf.worker.min.mjs", import.meta.url).href;
window.__pdfjsLib = lib;
window.dispatchEvent(new Event("pdfjs-loaded"));
