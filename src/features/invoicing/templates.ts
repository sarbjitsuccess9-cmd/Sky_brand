// Bill designs (pure). Eight user templates are token-driven presets of one renderer; 'sky-classic' is the admin-only
// pixel-faithful port of the owner's original invoice. Docs: docs/modules/invoicing.md → Designs.
import type { Design, DocColumns, PaperSize, TemplateId } from "./types";

export const ALL_COLUMNS: DocColumns = { sno: true, hsn: true, qty: true, unit: true, rate: true, disc: true, gst: true, amount: true };

export const FONT_CHOICES = [
  "Inter", "Poppins", "DM Sans", "Space Grotesk", "Montserrat", "Lato", "Roboto", "Nunito", "IBM Plex Sans", "Oswald",
  "Playfair Display", "Merriweather", "Source Serif 4", "Bricolage Grotesque", "JetBrains Mono",
] as const;

export const BASE_DESIGN: Design = {
  template: "modern",
  paper: "A4",
  primary: "#1463FF",
  accent: "#22D3EE",
  text: "#0B1020",
  muted: "#667085",
  font: "Inter",
  headingFont: "Inter",
  radius: 10,
  columns: ALL_COLUMNS,
  showLogo: true,
  showSignature: true,
  showBank: true,
  showQr: true,
  showTerms: true,
  showNotes: true,
  showWords: true,
  showTaxSummary: true,
  headerText: "",
  footerText: "Thank you for your business!",
  watermark: "",
};

export type TemplateDef = { id: TemplateId; name: string; blurb: string; paper: PaperSize; adminOnly?: boolean; preset: Partial<Design> };

export const TEMPLATES: TemplateDef[] = [
  {
    id: "modern", name: "Modern", blurb: "Clean blue band, rounded totals. The all-rounder.", paper: "A4",
    preset: { primary: "#1463FF", accent: "#22D3EE", font: "Inter", headingFont: "Bricolage Grotesque", radius: 12 },
  },
  {
    id: "minimal", name: "Minimal", blurb: "Lots of white, hairlines, no colour noise.", paper: "A4",
    preset: { primary: "#111827", accent: "#9CA3AF", font: "DM Sans", headingFont: "DM Sans", radius: 0, showQr: false },
  },
  {
    id: "classic", name: "Classic", blurb: "Serif headings and a boxed table — a traditional bill.", paper: "A4",
    preset: { primary: "#7A1F2B", accent: "#B8860B", font: "Source Serif 4", headingFont: "Playfair Display", radius: 2 },
  },
  {
    id: "bold", name: "Bold colour", blurb: "Full-colour header block with big white type.", paper: "A4",
    preset: { primary: "#E11D48", accent: "#FDBA74", font: "Poppins", headingFont: "Montserrat", radius: 16 },
  },
  {
    id: "gst", name: "GST detailed", blurb: "Taxable value, CGST/SGST/IGST per line and an HSN-wise tax summary.", paper: "A4",
    preset: { primary: "#0F766E", accent: "#5EEAD4", font: "IBM Plex Sans", headingFont: "IBM Plex Sans", radius: 4 },
  },
  {
    id: "compact", name: "Compact", blurb: "Small type, tight rows — fits long item lists on one page.", paper: "A4",
    preset: { primary: "#334155", accent: "#94A3B8", font: "Roboto", headingFont: "Roboto", radius: 4, showTerms: true },
  },
  {
    id: "a5", name: "A5 half-sheet", blurb: "Half-page bill for counter sales and pads.", paper: "A5",
    preset: { paper: "A5", primary: "#6D28D9", accent: "#C4B5FD", font: "Nunito", headingFont: "Nunito", radius: 10, columns: { ...ALL_COLUMNS, hsn: false, disc: false } },
  },
  {
    id: "thermal", name: "Thermal 80 mm", blurb: "Narrow receipt roll for POS printers.", paper: "THERMAL80",
    preset: { paper: "THERMAL80", primary: "#000000", accent: "#000000", font: "JetBrains Mono", headingFont: "JetBrains Mono", radius: 0, showQr: true, showSignature: false, showBank: false, columns: { ...ALL_COLUMNS, sno: false, hsn: false, unit: false, disc: false, gst: false } },
  },
  {
    id: "sky-classic", name: "Sky Classic", blurb: "The original Sky Brand invoice — navy & cyan, exactly as designed.", paper: "A4", adminOnly: true,
    preset: { primary: "#0a2351", accent: "#23acf2", font: "Poppins", headingFont: "Poppins", radius: 0 },
  },
];

export const templateById = (id: string | null | undefined) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]!;
/** Templates an owner may pick: 'sky-classic' only for the admin/company owner. */
export const templatesFor = (isAdmin: boolean) => TEMPLATES.filter((t) => isAdmin || !t.adminOnly);
export const PAPER_LABEL: Record<PaperSize, string> = { A4: "A4 (210 × 297 mm)", A5: "A5 (148 × 210 mm)", THERMAL80: "Thermal roll 80 mm" };

/** Preset of a template on top of the base design. */
export function presetDesign(template: TemplateId): Design {
  const t = templateById(template);
  return { ...BASE_DESIGN, ...t.preset, template: t.id, columns: { ...ALL_COLUMNS, ...(t.preset.columns ?? {}) } };
}

/** base → template preset → owner's saved settings → per-invoice override. Non-admins never get 'sky-classic'. */
export function resolveDesign(opts: { template?: string | null; saved?: Partial<Design> | null; override?: Partial<Design> | null; isAdmin: boolean }): Design {
  const pick = (id: string | null | undefined): TemplateId => {
    const t = TEMPLATES.find((x) => x.id === id);
    return t && (!t.adminOnly || opts.isAdmin) ? t.id : opts.isAdmin ? "sky-classic" : "modern";
  };
  const tpl = pick(opts.override?.template ?? opts.template ?? opts.saved?.template ?? (opts.isAdmin ? "sky-classic" : "modern"));
  // Saved settings only apply to the template they were saved for; a different template starts from its own preset.
  const savedFits = !opts.saved?.template || opts.saved.template === tpl;
  const merged = { ...presetDesign(tpl), ...(savedFits ? opts.saved : {}), ...opts.override, template: tpl };
  merged.columns = { ...ALL_COLUMNS, ...presetDesign(tpl).columns, ...(savedFits ? opts.saved?.columns : {}), ...opts.override?.columns };
  merged.paper = templateById(tpl).paper === "A4" ? (merged.paper === "THERMAL80" ? "A4" : merged.paper) : templateById(tpl).paper;
  if (tpl === "sky-classic") merged.paper = "A4";
  return merged;
}

export const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
