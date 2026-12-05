// Plain (server-safe) language list and helpers.
export type Dict = Record<string, string>;
export const LANGS = [
  { code: "en", native: "English", font: "" },
  { code: "hi", native: "हिन्दी", font: "Noto Sans Devanagari" },
  { code: "mr", native: "मराठी", font: "Noto Sans Devanagari" },
  { code: "gu", native: "ગુજરાતી", font: "Noto Sans Gujarati" },
  { code: "pa", native: "ਪੰਜਾਬੀ", font: "Noto Sans Gurmukhi" },
  { code: "bn", native: "বাংলা", font: "Noto Sans Bengali" },
  { code: "ta", native: "தமிழ்", font: "Noto Sans Tamil" },
  { code: "te", native: "తెలుగు", font: "Noto Sans Telugu" },
  { code: "kn", native: "ಕನ್ನಡ", font: "Noto Sans Kannada" },
  { code: "ml", native: "മലയാളം", font: "Noto Sans Malayalam" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const COOKIE = "mlmbiz_lang";
export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);
