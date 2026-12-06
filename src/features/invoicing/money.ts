// Pure money maths for bills (client + server): totals, GST split, round-off, Indian amount in words, financial years.
import type { DocType, LineCalc, LineInput, Numbering, PaymentStatus, TaxRateRow, Totals } from "./types";
import { DOC_TYPES } from "./types";

/** Round to 2 decimals without binary-float surprises (1.005 → 1.01). */
export const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const num = (v: unknown, fallback = 0) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : fallback;
};

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 1234567.5 → "12,34,567.50" */
export const formatMoney = (n: number) => inr.format(r2(n));
/** ₹ 12,34,567.50 */
export const rupees = (n: number) => `₹${formatMoney(n)}`;
/** Quantities: up to 3 decimals, no trailing zeros. */
export const formatQty = (n: number) => String(Math.round(n * 1000) / 1000);

export type CalcOptions = {
  /** Seller state = place of supply → CGST + SGST; otherwise IGST. */
  intra: boolean;
  /** Bill of supply / simple bill: no tax at all. */
  gst: boolean;
  /** Reverse charge: tax is shown but paid by the buyer, so it is left out of the grand total. */
  reverseCharge?: boolean;
  /** Round the grand total to the nearest rupee. */
  roundOff?: boolean;
};

export function calcLine(l: LineInput, o: Pick<CalcOptions, "intra" | "gst">): LineCalc {
  const qty = Math.max(0, num(l.qty));
  const rate = Math.max(0, num(l.rate));
  const gross = r2(qty * rate);
  const dv = Math.max(0, num(l.discValue));
  const discount = Math.min(gross, r2(l.discType === "amt" ? dv : (gross * Math.min(dv, 100)) / 100));
  const taxable = r2(gross - discount);
  const gstRate = o.gst ? Math.max(0, num(l.gstRate)) : 0;
  const cessRate = o.gst ? Math.max(0, num(l.cessRate)) : 0;
  let cgst = 0, sgst = 0, igst = 0;
  if (gstRate > 0) {
    if (o.intra) {
      cgst = r2((taxable * gstRate) / 200);
      sgst = cgst;
    } else igst = r2((taxable * gstRate) / 100);
  }
  const cess = r2((taxable * cessRate) / 100);
  return { ...l, qty, rate, discValue: dv, gstRate, cessRate, gross, discount, taxable, cgst, sgst, igst, cess, total: r2(taxable + cgst + sgst + igst + cess) };
}

export function calcTotals(lines: LineInput[], o: CalcOptions): Totals {
  const calc = lines.map((l) => calcLine(l, o));
  const sum = (f: (l: LineCalc) => number, only?: "item" | "charge") => r2(calc.filter((l) => !only || l.kind === only).reduce((s, l) => s + f(l), 0));
  const cgst = sum((l) => l.cgst), sgst = sum((l) => l.sgst), igst = sum((l) => l.igst), cess = sum((l) => l.cess);
  const taxable = sum((l) => l.taxable);
  const tax = r2(cgst + sgst + igst + cess);
  const raw = r2(taxable + (o.reverseCharge ? 0 : tax));
  const grand = o.roundOff ? Math.round(raw) : raw;
  const map = new Map<number, TaxRateRow>();
  for (const l of calc) {
    const row = map.get(l.gstRate) ?? { rate: l.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
    row.taxable = r2(row.taxable + l.taxable);
    row.cgst = r2(row.cgst + l.cgst);
    row.sgst = r2(row.sgst + l.sgst);
    row.igst = r2(row.igst + l.igst);
    row.cess = r2(row.cess + l.cess);
    map.set(l.gstRate, row);
  }
  return {
    lines: calc,
    qty: r2(calc.filter((l) => l.kind === "item").reduce((s, l) => s + l.qty, 0)),
    subtotal: sum((l) => l.gross, "item"),
    discount: sum((l) => l.discount),
    charges: sum((l) => l.taxable, "charge"),
    taxable,
    cgst, sgst, igst, cess, tax,
    roundOff: r2(grand - raw),
    grand: r2(grand),
    byRate: [...map.values()].sort((a, b) => a.rate - b.rate),
  };
}

/** pending / partial / paid from the amount received so far (0.5 paise tolerance). */
export function paymentStatusFor(paid: number, grand: number): PaymentStatus {
  if (grand > 0 && paid >= grand - 0.005) return "paid";
  if (paid > 0.004) return "partial";
  return grand <= 0 ? "paid" : "pending";
}

// ---------- amount in words (Indian system) ----------
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n: number) => (n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const below1000 = (n: number) => `${n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? " " : ""}` : ""}${n % 100 ? below100(n % 100) : ""}`;

/** 1234567 → "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven" */
export function numberToWordsIN(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${numberToWordsIN(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  return parts.join(" ");
}

/** 1234.5 → "Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only" */
export function amountInWords(amount: number): string {
  const a = r2(Math.abs(amount));
  const rupeesPart = Math.floor(a);
  const paise = Math.round((a - rupeesPart) * 100);
  let s = `Rupees ${numberToWordsIN(rupeesPart)}`;
  if (paise) s += ` and ${numberToWordsIN(paise)} Paise`;
  return `${s} Only`;
}

// ---------- financial year & numbering ----------
/** Indian financial year (1 Apr – 31 Mar) of a YYYY-MM-DD date: "2026-27" (long) or "26-27" (short). */
export function financialYear(date: string, style: "long" | "short" = "long"): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const start = m >= 4 ? y : y - 1;
  const end = String((start + 1) % 100).padStart(2, "0");
  return style === "short" ? `${String(start % 100).padStart(2, "0")}-${end}` : `${start}-${end}`;
}

export const DEFAULT_NUMBERING: Numbering = {
  prefix: Object.fromEntries((Object.keys(DOC_TYPES) as DocType[]).map((t) => [t, DOC_TYPES[t].prefix])) as Record<DocType, string>,
  pad: 3,
  fy: "long",
};

/** TX/2026-27/001 */
export function formatInvoiceNo(n: Numbering, type: DocType, fyLong: string, seq: number): string {
  const fy = n.fy === "short" ? `${fyLong.slice(2, 4)}-${fyLong.slice(5)}` : fyLong;
  return `${n.prefix[type] || DOC_TYPES[type].prefix}/${fy}/${String(seq).padStart(n.pad, "0")}`;
}

export const todayISO = () => {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const addDaysISO = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
/** 2026-12-06 → 06 Dec 2026 */
export const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).replace(/ /g, " ");
};
