// Shared contract of the invoicing module (pure types + constants — safe in client and server code).
// Docs: docs/modules/invoicing.md

/** Owner of bills = (role, id). entrepreneur → eb_vendor_list.id · admin/company → ('admin', 0). Later: vendor, retailer. */
export type OwnerRole = "entrepreneur" | "admin" | "vendor" | "retailer";
export type Owner = { role: OwnerRole; id: number };
export const ownerKey = (o: Owner) => `${o.role}:${o.id}`;
export const isAdminOwner = (o: Owner) => o.role === "admin";
/** Where this owner's invoicing screens live. */
export const invoicingBase = (o: Owner | OwnerRole) => ((typeof o === "string" ? o : o.role) === "admin" ? "/admin/invoices" : "/engine/invoices");

// ---------- document types ----------
export type DocType = "tax_invoice" | "bill_of_supply" | "receipt_voucher" | "refund_voucher" | "credit_note" | "kacha";
export const DOC_TYPES: Record<DocType, { label: string; title: string; prefix: string; hint: string; gst: boolean; isNote?: boolean }> = {
  tax_invoice: { label: "Tax invoice", title: "TAX INVOICE", prefix: "TX", hint: "For GST-registered sales — shows CGST/SGST or IGST.", gst: true },
  bill_of_supply: { label: "Bill of supply", title: "BILL OF SUPPLY", prefix: "BS", hint: "No tax charged — for exempt goods or if you are not GST-registered.", gst: false },
  receipt_voucher: { label: "Receipt voucher (advance)", title: "RECEIPT VOUCHER", prefix: "RV", hint: "When you receive an advance before supplying.", gst: true },
  refund_voucher: { label: "Refund voucher", title: "REFUND VOUCHER", prefix: "RF", hint: "When you give an advance back.", gst: true, isNote: true },
  credit_note: { label: "Credit note", title: "CREDIT NOTE", prefix: "CN", hint: "Corrects an issued invoice (return, discount, error).", gst: true, isNote: true },
  kacha: { label: "Simple bill", title: "BILL", prefix: "KB", hint: "A quick informal bill — no GST details.", gst: false },
};
export const DOC_TYPE_IDS = Object.keys(DOC_TYPES) as DocType[];

export type InvoiceStatus = "draft" | "issued" | "cancelled";
export type PaymentStatus = "pending" | "partial" | "paid";
export type PaymentMethod = "upi" | "card" | "cash" | "bank" | "cheque" | "credit" | "later";
export const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "cash", label: "Cash" },
  { id: "bank", label: "Bank transfer" },
  { id: "cheque", label: "Cheque" },
  { id: "credit", label: "Credit" },
  { id: "later", label: "Pay later" },
];
export const paymentMethodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.id === m)?.label ?? "";

export const UNITS = ["pcs", "nos", "kg", "g", "ltr", "ml", "box", "pkt", "set", "pair", "dozen", "mtr", "sqft", "sqm", "ton", "bag", "hr", "day", "month", "job", "svc"] as const;
export const GST_SLABS = [0, 0.25, 1.5, 3, 5, 12, 18, 28, 40] as const;

// ---------- input (editor → server action / API) ----------
export type LineKind = "item" | "charge";
export type LineInput = {
  kind: LineKind;
  name: string;
  description?: string;
  hsn: string;
  qty: number;
  unit: string;
  rate: number;
  discType: "pct" | "amt";
  discValue: number;
  gstRate: number;
  cessRate: number;
  productId?: number | null;
  catalogId?: number | null;
};
export type CustomerInput = {
  id?: number | null;
  name: string;
  gstin: string;
  pan: string;
  mobile: string;
  email: string;
  stateCode: string;
  billing: string;
  shipping: string;
};
export type InvoiceInput = {
  docType: DocType;
  invoiceDate: string; // YYYY-MM-DD
  dueDate?: string | null;
  customer: CustomerInput;
  placeOfSupply: string; // 2-digit state code
  reverseCharge: boolean;
  lines: LineInput[];
  paymentMethod: PaymentMethod | "";
  paymentStatus: PaymentStatus;
  paidAmount: number; // for status 'partial' (and 'paid' = grand total)
  paymentRef?: string;
  notes: string;
  terms: string;
  template: string; // '' = owner's default design
  designOverride?: Partial<Design> | null;
  refInvoiceId?: number | null;
  refReason?: string;
  saveCustomer?: boolean;
  saveProducts?: boolean;
};

// ---------- calculation ----------
export type LineCalc = LineInput & { gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; cess: number; total: number };
export type TaxRateRow = { rate: number; taxable: number; cgst: number; sgst: number; igst: number; cess: number };
export type Totals = {
  lines: LineCalc[];
  qty: number;
  subtotal: number; // Σ qty × rate (items)
  discount: number;
  charges: number; // taxable value of charges
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  tax: number; // cgst + sgst + igst + cess
  roundOff: number;
  grand: number; // payable (excludes tax when reverse charge)
  byRate: TaxRateRow[];
};

// ---------- owner profile / numbering ----------
export type Numbering = { prefix: Record<DocType, string>; pad: number; fy: "long" | "short" };
export type OwnerProfile = {
  ownerRole: OwnerRole;
  ownerId: number;
  businessName: string;
  gstin: string;
  pan: string;
  gstRegistered: boolean;
  stateCode: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  bankHolder: string;
  bankName: string;
  bankBranch: string;
  bankAccount: string;
  bankIfsc: string;
  upiId: string;
  logo: string;
  signature: string;
  defaultTerms: string;
  defaultNotes: string;
  defaultDueDays: number;
  numbering: Numbering;
  roundOff: boolean;
};
/** The seller block frozen into an invoice when it is saved. */
export type SellerSnapshot = Pick<
  OwnerProfile,
  "businessName" | "gstin" | "pan" | "gstRegistered" | "stateCode" | "address" | "phone" | "email" | "website" | "bankHolder" | "bankName" | "bankBranch" | "bankAccount" | "bankIfsc" | "upiId" | "logo" | "signature"
>;

// ---------- rows ----------
export type CustomerRow = {
  id: number;
  name: string;
  businessName: string;
  tags: string;
  creditLimit: number | null;
  paymentTermsDays: number | null;
  birthday: string | null;
  anniversary: string | null;
  preferredTemplate: string;
  source: string;
  gstin: string;
  pan: string;
  mobile: string;
  email: string;
  stateCode: string;
  billing: string;
  shipping: string;
  notes: string;
};
export type ProductRow = {
  id: number;
  name: string;
  description: string;
  hsn: string;
  unit: string;
  rate: number;
  gstRate: number;
  cessRate: number;
  isService: boolean;
  catalogId: number | null;
  timesUsed: number;
};
export type CatalogRow = {
  id: number;
  name: string;
  category: string;
  hsn: string;
  gstRate: number;
  cessRate: number;
  unit: string;
  isService: boolean;
  keywords: string;
  rateAsOf: string | null;
  verify: boolean;
  isActive: boolean;
};
/** One autocomplete suggestion: owner products first, then catalog. */
export type ProductSuggestion = {
  source: "mine" | "catalog";
  id: number;
  name: string;
  hsn: string;
  unit: string;
  rate: number;
  gstRate: number;
  cessRate: number;
  isService: boolean;
  category?: string;
  verify?: boolean;
  description?: string;
};

export type InvoiceRow = {
  id: number;
  ownerRole: OwnerRole;
  ownerId: number;
  docType: DocType;
  status: InvoiceStatus;
  invoiceNo: string | null;
  fy: string;
  invoiceDate: string;
  dueDate: string | null;
  customerId: number | null;
  customerName: string;
  customerGstin: string;
  customerPan: string;
  customerMobile: string;
  customerEmail: string;
  customerStateCode: string;
  billing: string;
  shipping: string;
  placeOfSupply: string;
  sellerStateCode: string;
  isIntra: boolean;
  reverseCharge: boolean;
  subtotal: number;
  discountTotal: number;
  chargesTotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  cessTotal: number;
  roundOff: number;
  grandTotal: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  notes: string;
  terms: string;
  template: string;
  refInvoiceId: number | null;
  refReason: string;
  isReturned: boolean;
  isDeleted: boolean;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type PaymentRow = { id: number; invoiceId: number; amount: number; method: string; paidOn: string; reference: string; note: string; createdAt: string };
export type AuditRow = { id: number; invoiceId: number | null; action: string; actorRole: string; actorId: number; summary: string; detail: string | null; createdAt: string };
export type InvoiceFull = {
  invoice: InvoiceRow;
  items: LineCalc[];
  payments: PaymentRow[];
  seller: SellerSnapshot;
  designOverride: Partial<Design> | null;
  /** Original invoice number for credit/refund notes. */
  refInvoiceNo?: string | null;
};
/** A row of the invoice list (what dashboards/APIs need, no lines). */
export type InvoiceListItem = Pick<
  InvoiceRow,
  "id" | "docType" | "status" | "invoiceNo" | "invoiceDate" | "dueDate" | "customerName" | "customerGstin" | "grandTotal" | "paidAmount" | "paymentStatus" | "isReturned" | "isDeleted" | "taxableTotal" | "cgstTotal" | "sgstTotal" | "igstTotal" | "cessTotal" | "createdAt" | "updatedAt"
> & { overdue: boolean };
export type InvoiceFilters = {
  status?: InvoiceStatus | "all";
  docType?: DocType;
  paymentStatus?: PaymentStatus | "overdue";
  q?: string;
  from?: string;
  to?: string;
  trash?: boolean;
  customerId?: number;
  page?: number;
  pageSize?: number;
};

// ---------- design ----------
export type TemplateId = "modern" | "minimal" | "classic" | "bold" | "gst" | "compact" | "a5" | "thermal" | "sky-classic";
export type PaperSize = "A4" | "A5" | "THERMAL80";
export type DocColumns = { sno: boolean; hsn: boolean; qty: boolean; unit: boolean; rate: boolean; disc: boolean; gst: boolean; amount: boolean };
export type Design = {
  template: TemplateId;
  paper: PaperSize;
  primary: string;
  accent: string;
  text: string;
  muted: string;
  font: string; // Google font family for body
  headingFont: string; // Google font family for headings
  radius: number; // px
  columns: DocColumns;
  showLogo: boolean;
  showSignature: boolean;
  showBank: boolean;
  showQr: boolean;
  showTerms: boolean;
  showNotes: boolean;
  showWords: boolean;
  showTaxSummary: boolean;
  headerText: string;
  footerText: string;
  watermark: string;
};

/** Everything a template needs to draw one bill (also used for live previews). */
export type DocData = {
  docType: DocType;
  status: InvoiceStatus;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string | null;
  seller: SellerSnapshot;
  customer: { name: string; gstin: string; pan: string; mobile: string; email: string; stateCode: string; billing: string; shipping: string };
  placeOfSupply: string;
  isIntra: boolean;
  reverseCharge: boolean;
  totals: Totals;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  notes: string;
  terms: string;
  refInvoiceNo?: string | null;
  refReason?: string;
  isReturned?: boolean;
};

export const FY_LAUNCH_NOTE = "Rates are reference only — confirm with your CA.";

// ---------- bills from orders ----------
export type OrderBilled = { invoiceId: number; invoiceNo: string | null; status: InvoiceStatus };
/** One order in the "Create from orders" picker. */
export type OrderBillRow = {
  id: number;
  code: string;
  date: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  status: number;
  paymentStatus: string;
  paymentMethod: string;
  source: string;
  total: number;
  itemCount: number;
  firstItem: string;
  billed: OrderBilled | null;
};
export type OrderFilters = { q?: string; status?: number | null; from?: string; to?: string; billed?: "all" | "unbilled" | "billed"; source?: string; page?: number; pageSize?: number };
export type BillFromOrders = {
  input: InvoiceInput;
  orders: { id: number; code: string; status: number }[];
  warnings: string[];
  sameCustomer: boolean;
};

export type CustomerAddress = { id?: number; label: string; address: string; stateCode: string };
export type CustomerFull = CustomerRow & { addresses: CustomerAddress[] };
export type CustomerListRow = CustomerRow & { bills: number; billed: number; outstanding: number };
