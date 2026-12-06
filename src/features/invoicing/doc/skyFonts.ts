import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * 'sky-classic' keeps the owner's font-family names (Samsung Sharp Sans / SamsungOne). Those font files are not in the repo:
 * drop them into public/fonts/invoice/ as  samsungsharpsans.otf  and  SamsungOne-400.ttf  and they are picked up automatically
 * (Poppins is the fallback until then).
 */
export const skyFontFilesPresent = () =>
  existsSync(path.join(process.cwd(), "public/fonts/invoice/samsungsharpsans.otf")) && existsSync(path.join(process.cwd(), "public/fonts/invoice/SamsungOne-400.ttf"));
