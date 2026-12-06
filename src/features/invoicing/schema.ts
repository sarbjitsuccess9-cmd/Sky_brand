// Zod schemas shared by the editor, the server actions and the API. Friendly messages — they are shown to people.
import { z } from "zod";
import { DOC_TYPE_IDS, DOC_TYPES, type DocType } from "./types";
import { stateByCode, validateGstin, validatePan } from "./gst";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date.");
const money = (label: string) => z.number({ error: `${label} must be a number.` }).finite().min(0, `${label} can't be negative.`).max(9_99_99_99_999, `${label} is too large.`);

export const lineSchema = z.object({
  kind: z.enum(["item", "charge"]).default("item"),
  name: z.string().trim().min(1, "Give every row a name.").max(255, "Item name is too long."),
  description: z.string().trim().max(255).optional().default(""),
  hsn: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})?$/, "HSN/SAC must be 4, 6 or 8 digits.").default(""),
  qty: z.number({ error: "Quantity must be a number." }).positive("Quantity must be more than 0.").max(99_99_999, "Quantity is too large."),
  unit: z.string().trim().min(1).max(12).default("pcs"),
  rate: money("Price"),
  discType: z.enum(["pct", "amt"]).default("pct"),
  discValue: money("Discount"),
  gstRate: z.number().min(0, "GST can't be negative.").max(100, "GST can't be above 100%.").default(0),
  cessRate: z.number().min(0).max(100).default(0),
  productId: z.number().int().positive().nullish(),
  catalogId: z.number().int().positive().nullish(),
});

export const customerSchema = z.object({
  id: z.number().int().positive().nullish(),
  name: z.string().trim().max(190, "Name is too long.").default(""),
  gstin: z.string().trim().toUpperCase().max(15).default(""),
  pan: z.string().trim().toUpperCase().max(10).default(""),
  mobile: z.string().trim().regex(/^(\+?\d[\d\s-]{7,16})?$/, "Enter a valid mobile number.").default(""),
  email: z.string().trim().max(150).regex(/^([^\s@]+@[^\s@]+\.[^\s@]{2,})?$/, "That email doesn't look right.").default(""),
  stateCode: z.string().trim().max(2).default(""),
  billing: z.string().trim().max(500).default(""),
  shipping: z.string().trim().max(500).default(""),
});

export const invoiceInputSchema = z
  .object({
    docType: z.enum(DOC_TYPE_IDS as [DocType, ...DocType[]]),
    invoiceDate: date,
    dueDate: date.nullish(),
    customer: customerSchema,
    placeOfSupply: z.string().trim().max(2).default(""),
    reverseCharge: z.boolean().default(false),
    lines: z.array(lineSchema).min(1, "Add at least one item.").max(500, "A bill can have up to 500 rows."),
    paymentMethod: z.enum(["", "upi", "card", "cash", "bank", "cheque", "credit", "later"]).default(""),
    paymentStatus: z.enum(["pending", "partial", "paid"]).default("pending"),
    paidAmount: z.number().min(0).default(0),
    paymentRef: z.string().trim().max(120).optional().default(""),
    notes: z.string().max(2000).default(""),
    terms: z.string().max(4000).default(""),
    template: z.string().max(32).default(""),
    designOverride: z.record(z.string(), z.unknown()).nullish(),
    refInvoiceId: z.number().int().positive().nullish(),
    refReason: z.string().trim().max(255).optional().default(""),
    saveCustomer: z.boolean().optional().default(true),
    saveProducts: z.boolean().optional().default(true),
  })
  .superRefine((v, ctx) => {
    const t = DOC_TYPES[v.docType];
    const c = v.customer;
    if (!c.name && v.docType !== "kacha") ctx.addIssue({ code: "custom", path: ["customer", "name"], message: "Who is this bill for? Add the customer's name." });
    if (c.gstin) {
      const g = validateGstin(c.gstin);
      if (!g.ok) ctx.addIssue({ code: "custom", path: ["customer", "gstin"], message: g.error ?? "Check the GSTIN." });
    }
    if (c.pan) {
      const p = validatePan(c.pan);
      if (!p.ok) ctx.addIssue({ code: "custom", path: ["customer", "pan"], message: p.error ?? "Check the PAN." });
    }
    if (c.stateCode && !stateByCode(c.stateCode)) ctx.addIssue({ code: "custom", path: ["customer", "stateCode"], message: "Pick the customer's state from the list." });
    if (t.gst) {
      if (!v.placeOfSupply || !stateByCode(v.placeOfSupply)) ctx.addIssue({ code: "custom", path: ["placeOfSupply"], message: "Choose the place of supply — it decides CGST/SGST or IGST." });
    }
    if (v.dueDate && v.dueDate < v.invoiceDate) ctx.addIssue({ code: "custom", path: ["dueDate"], message: "The due date can't be before the bill date." });
    if (v.docType === "credit_note" && !v.refInvoiceId && !v.refReason) ctx.addIssue({ code: "custom", path: ["refReason"], message: "Say why you are issuing this credit note." });
  });

export type InvoiceInputParsed = z.infer<typeof invoiceInputSchema>;

/** First friendly message of a zod error, with the field path for highlighting. */
export function firstIssue(e: z.ZodError): { message: string; path: string } {
  const i = e.issues[0];
  return { message: i?.message ?? "Please check the form.", path: (i?.path ?? []).join(".") };
}

export const profileSchema = z.object({
  businessName: z.string().trim().min(1, "Add your business name — it prints on every bill.").max(190),
  gstRegistered: z.boolean(),
  gstin: z.string().trim().toUpperCase().max(15).default(""),
  pan: z.string().trim().toUpperCase().max(10).default(""),
  stateCode: z.string().trim().max(2).default(""),
  address: z.string().trim().max(500).default(""),
  phone: z.string().trim().max(40).default(""),
  email: z.string().trim().max(150).regex(/^([^\s@]+@[^\s@]+\.[^\s@]{2,})?$/, "That email doesn't look right.").default(""),
  website: z.string().trim().max(190).default(""),
  bankHolder: z.string().trim().max(150).default(""),
  bankName: z.string().trim().max(120).default(""),
  bankBranch: z.string().trim().max(120).default(""),
  bankAccount: z.string().trim().max(40).default(""),
  bankIfsc: z.string().trim().toUpperCase().max(20).default(""),
  upiId: z.string().trim().max(80).regex(/^([\w.\-]{2,}@[A-Za-z][\w.\-]{1,})?$/, "UPI ID looks like name@bank.").default(""),
  logo: z.string().max(400_000, "That logo is too large — try a smaller image.").regex(/^(data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)?$/, "Please upload a PNG, JPG or WebP image.").default(""),
  signature: z.string().max(400_000, "That signature image is too large.").regex(/^(data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)?$/, "Please upload a PNG, JPG or WebP image.").default(""),
  defaultTerms: z.string().max(4000).default(""),
  defaultNotes: z.string().max(2000).default(""),
  defaultDueDays: z.number().int().min(0).max(365).default(15),
  roundOff: z.boolean().default(true),
  numbering: z.object({
    prefix: z.record(z.string(), z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,5}$/, "Prefixes are 1–5 letters or digits.")),
    pad: z.number().int().min(1).max(6),
    fy: z.enum(["long", "short"]),
  }),
}).superRefine((v, ctx) => {
  if (v.gstRegistered && v.gstin) {
    const g = validateGstin(v.gstin);
    if (!g.ok) ctx.addIssue({ code: "custom", path: ["gstin"], message: g.error ?? "Check the GSTIN." });
  }
  if (v.pan) {
    const p = validatePan(v.pan);
    if (!p.ok) ctx.addIssue({ code: "custom", path: ["pan"], message: p.error ?? "Check the PAN." });
  }
  if (v.stateCode && !stateByCode(v.stateCode)) ctx.addIssue({ code: "custom", path: ["stateCode"], message: "Pick your state from the list." });
});

export const productSchema = z.object({
  id: z.number().int().positive().nullish(),
  name: z.string().trim().min(1, "Give the product a name.").max(190),
  description: z.string().trim().max(255).default(""),
  hsn: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})?$/, "HSN/SAC must be 4, 6 or 8 digits.").default(""),
  unit: z.string().trim().min(1).max(12).default("pcs"),
  rate: z.number().min(0, "Price can't be negative.").max(9_99_99_99_999),
  gstRate: z.number().min(0).max(100),
  cessRate: z.number().min(0).max(100).default(0),
  isService: z.boolean().default(false),
  catalogId: z.number().int().positive().nullish(),
});

export const catalogSchema = z.object({
  id: z.number().int().positive().nullish(),
  name: z.string().trim().min(1, "Name is required.").max(190),
  category: z.string().trim().min(1, "Pick or type a category.").max(80),
  hsn: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})$/, "HSN/SAC must be 4, 6 or 8 digits."),
  gstRate: z.number().min(0).max(100),
  cessRate: z.number().min(0).max(100).default(0),
  unit: z.string().trim().min(1).max(12).default("pcs"),
  isService: z.boolean().default(false),
  keywords: z.string().trim().max(255).default(""),
  verify: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const paymentSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: z.number({ error: "Enter the amount received." }).positive("Amount must be more than 0.").max(9_99_99_99_999),
  method: z.enum(["upi", "card", "cash", "bank", "cheque", "credit", "later"]),
  paidOn: date,
  reference: z.string().trim().max(120).default(""),
  note: z.string().trim().max(255).default(""),
});

export const designSchema = z.object({
  template: z.string().max(32),
  paper: z.enum(["A4", "A5", "THERMAL80"]),
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  text: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  muted: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  font: z.string().max(40),
  headingFont: z.string().max(40),
  radius: z.number().min(0).max(24),
  columns: z.object({ sno: z.boolean(), hsn: z.boolean(), qty: z.boolean(), unit: z.boolean(), rate: z.boolean(), disc: z.boolean(), gst: z.boolean(), amount: z.boolean() }),
  showLogo: z.boolean(), showSignature: z.boolean(), showBank: z.boolean(), showQr: z.boolean(), showTerms: z.boolean(),
  showNotes: z.boolean(), showWords: z.boolean(), showTaxSummary: z.boolean(),
  headerText: z.string().max(120), footerText: z.string().max(160), watermark: z.string().max(24),
});

const dateOrNull = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date.").nullish().transform((v) => v || null);
/** Full customer record (the customers screens) — every field editable. */
export const customerFullSchema = customerSchema.extend({
  businessName: z.string().trim().max(190).default(""),
  notes: z.string().trim().max(255).default(""),
  tags: z.string().trim().max(255).default(""),
  creditLimit: z.number().min(0).max(9_99_99_99_999).nullish().transform((v) => v ?? null),
  paymentTermsDays: z.number().int().min(0).max(365).nullish().transform((v) => v ?? null),
  birthday: dateOrNull,
  anniversary: dateOrNull,
  preferredTemplate: z.string().max(32).default(""),
  source: z.string().max(12).default("manual"),
  addresses: z.array(z.object({ id: z.number().int().positive().nullish(), label: z.string().trim().max(60).default(""), address: z.string().trim().min(1, "An extra address can't be empty.").max(500), stateCode: z.string().max(2).default("") })).max(20).default([]),
});
