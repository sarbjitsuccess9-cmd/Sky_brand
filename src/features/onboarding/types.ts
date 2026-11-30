// Wizard draft — kept in the browser (localStorage) until the founder launches.
// The password is never stored in the draft.
import type { DocKey } from "./data";

export type DocMode = "have" | "help" | "skip";
export type DocDraft = { mode: DocMode; number: string; file: string | null };

export type LogoStyle = { shape: LogoShape; bg: string; fg: string; font: LogoFont };
export type LogoShape = "circle" | "squircle" | "hexagon" | "arch";
export type LogoFont = "serif" | "sans" | "mono";

export type WizardDraft = {
  step: number;
  ideaMode: "new" | "type" | null;
  ideaName: string;
  typeKey: string | null;
  typeId: number | null;
  typeName: string | null;
  typeCategory: string | null;
  brandName: string;
  logoUrl: string | null;
  logoKind: "upload" | "generated" | null;
  logoStyle: LogoStyle;
  country: string; // Country.code
  state: string;
  city: string;
  platforms: string[];
  categoryId: number | null;
  categoryName: string | null;
  newCategory: string;
  skipProduct: boolean;
  productName: string;
  productPrice: string;
  productMrp: string;
  productStock: string;
  productImage: string | null;
  description: string;
  legal: string;
  docs: Record<DocKey, DocDraft>;
  name: string;
  email: string;
  mobile: string;
};

export const EMPTY_DRAFT: WizardDraft = {
  step: 0,
  ideaMode: null,
  ideaName: "",
  typeKey: null,
  typeId: null,
  typeName: null,
  typeCategory: null,
  brandName: "",
  logoUrl: null,
  logoKind: null,
  logoStyle: { shape: "squircle", bg: "#1463ff", fg: "#ffffff", font: "serif" },
  country: "IN",
  state: "",
  city: "",
  platforms: [],
  categoryId: null,
  categoryName: null,
  newCategory: "",
  skipProduct: false,
  productName: "",
  productPrice: "",
  productMrp: "",
  productStock: "25",
  productImage: null,
  description: "",
  legal: "",
  docs: {
    gst: { mode: "skip", number: "", file: null },
    pan: { mode: "skip", number: "", file: null },
    udyam: { mode: "skip", number: "", file: null },
  },
  name: "",
  email: "",
  mobile: "",
};

export type SubmitResult = { ok: true; slug: string } | { ok: false; error: string; step?: number; loginHref?: string };
