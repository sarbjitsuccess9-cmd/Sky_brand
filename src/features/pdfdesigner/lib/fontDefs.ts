// Bundled fonts (files live in /public/pdf-fonts, copied by scripts/pdf-assets.mjs — nothing is fetched from Google at run time).
// Every font has a latin face, a latin-ext face (for the rupee sign ₹) and the page falls back to Noto Sans Devanagari for Hindi/Marathi.

export type FontDef = {
  key: string;
  label: string;
  group: "Sans" | "Serif" | "Script" | "Classic (built into every PDF)";
  /** CSS family stack used in the editor */
  css: string;
  /** file stem under /pdf-fonts, e.g. "inter" → inter-latin-400-normal.woff */
  stem?: string;
  italic: boolean;
  std?: "Helvetica" | "TimesRoman" | "Courier";
};

export const FONTS: FontDef[] = [
  { key: "inter", label: "Inter", group: "Sans", css: '"PD inter","PD inter ext","PD deva"', stem: "inter", italic: true },
  { key: "poppins", label: "Poppins", group: "Sans", css: '"PD poppins","PD poppins ext","PD deva"', stem: "poppins", italic: true },
  { key: "montserrat", label: "Montserrat", group: "Sans", css: '"PD montserrat","PD montserrat ext","PD deva"', stem: "montserrat", italic: true },
  { key: "playfair-display", label: "Playfair Display", group: "Serif", css: '"PD playfair-display","PD playfair-display ext","PD deva"', stem: "playfair-display", italic: true },
  { key: "lora", label: "Lora", group: "Serif", css: '"PD lora","PD lora ext","PD deva"', stem: "lora", italic: true },
  { key: "dancing-script", label: "Dancing Script", group: "Script", css: '"PD dancing-script","PD dancing-script ext","PD deva"', stem: "dancing-script", italic: false },
  { key: "helvetica", label: "Helvetica (classic)", group: "Classic (built into every PDF)", css: 'Helvetica, Arial, "PD inter ext", sans-serif', italic: true, std: "Helvetica" },
  { key: "times", label: "Times (classic)", group: "Classic (built into every PDF)", css: '"Times New Roman", Times, "PD lora ext", serif', italic: true, std: "TimesRoman" },
  { key: "courier", label: "Courier (classic)", group: "Classic (built into every PDF)", css: '"Courier New", Courier, monospace', italic: true, std: "Courier" },
];
export const fontDef = (key: string): FontDef => FONTS.find((f) => f.key === key) ?? FONTS[0]!;

/** URL of one face file. `sub` = latin | ext. */
export const fontFile = (stem: string, sub: "latin" | "ext", weight: 400 | 700, italic: boolean) =>
  `/pdf-fonts/${stem}-${sub}-${weight}-${italic && sub === "latin" ? "italic" : "normal"}.woff`;
export const devaFile = (weight: 400 | 700) => `/pdf-fonts/noto-devanagari-${weight}-normal.woff`;
