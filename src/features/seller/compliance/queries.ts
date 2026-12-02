import "server-only";
import { one, query } from "@/lib/db";
import { sellerProductFilter, type Seller } from "../identity";

export type DocType = "gstin" | "pan" | "msme" | "fssai" | "trade_licence" | "iec" | "shop_act" | "trademark" | "iso" | "drug_licence" | "other";

export const DOC_TYPES: { value: DocType; label: string; hint: string; recommended: boolean; expires: boolean }[] = [
  { value: "gstin", label: "GST certificate", hint: "15-character GSTIN, e.g. 27AABCH1234M1Z5", recommended: true, expires: false },
  { value: "pan", label: "PAN card", hint: "Business or proprietor PAN, e.g. ABCDE1234F", recommended: true, expires: false },
  { value: "msme", label: "MSME / Udyam", hint: "Udyam number, e.g. UDYAM-MH-26-0012345", recommended: true, expires: false },
  { value: "trade_licence", label: "Trade licence", hint: "From your municipal corporation", recommended: false, expires: true },
  { value: "shop_act", label: "Shop & Establishment", hint: "State shop act registration", recommended: false, expires: true },
  { value: "fssai", label: "FSSAI licence", hint: "Required for food products — 14 digits", recommended: false, expires: true },
  { value: "drug_licence", label: "Drug licence", hint: "Required for pharmacy / medicines", recommended: false, expires: true },
  { value: "iec", label: "Import Export Code", hint: "10-character IEC for import/export", recommended: false, expires: false },
  { value: "trademark", label: "Trademark", hint: "Application or registration number", recommended: false, expires: true },
  { value: "iso", label: "ISO / quality certificate", hint: "ISO 9001 and similar", recommended: false, expires: true },
  { value: "other", label: "Other certificate", hint: "Anything buyers ask for", recommended: false, expires: true },
];

export const CA_SERVICES: { value: string; label: string; from: string }[] = [
  { value: "gst_registration", label: "GST registration", from: "3–7 working days" },
  { value: "gst_returns", label: "Monthly / quarterly GST returns", from: "Every filing period" },
  { value: "msme_udyam", label: "MSME / Udyam registration", from: "1–2 days" },
  { value: "fssai", label: "FSSAI food licence", from: "7–30 days" },
  { value: "trade_licence", label: "Trade / shop licence", from: "7–21 days" },
  { value: "iec", label: "Import Export Code (IEC)", from: "2–5 days" },
  { value: "trademark", label: "Trademark filing", from: "Filing in 2–3 days" },
  { value: "company_registration", label: "Company / LLP registration", from: "7–15 days" },
  { value: "income_tax", label: "Income tax return", from: "Before the due date" },
  { value: "other", label: "Something else", from: "We'll call you" },
];

/** Above this turnover GST registration is mandatory for most goods sellers (₹20 lakh for services and some states). */
export const GST_THRESHOLD = 40_00_000;

export type SellerDocument = {
  id: number;
  doc_type: DocType;
  doc_number: string | null;
  file_path: string | null;
  issued_on: string | null;
  expires_on: string | null;
  status: "uploaded" | "verified" | "rejected" | "expired";
  notes: string | null;
  created_at: string;
};

export async function listDocuments(seller: Pick<Seller, "role" | "id">): Promise<SellerDocument[]> {
  return query<SellerDocument>(
    `SELECT id, doc_type, doc_number, file_path, issued_on, expires_on,
            IF(status <> 'rejected' AND expires_on IS NOT NULL AND expires_on < CURDATE(), 'expired', status) AS status, notes, created_at
     FROM seller_documents WHERE seller_role = ? AND seller_id = ? ORDER BY created_at DESC`,
    [seller.role, seller.id],
  );
}

/** The seller's GSTIN: retail sellers keep it on b_vendor_list.gst_number; everyone can also have it on file as a document. */
export async function currentGstin(seller: Pick<Seller, "role" | "id">): Promise<string | null> {
  if (seller.role === "retailer") {
    const r = await one<{ gst_number: string | null }>("SELECT gst_number FROM b_vendor_list WHERE id = ?", [seller.id]);
    if (r?.gst_number) return r.gst_number;
  }
  const d = await one<{ doc_number: string | null }>(
    "SELECT doc_number FROM seller_documents WHERE seller_role = ? AND seller_id = ? AND doc_type = 'gstin' AND doc_number IS NOT NULL AND status <> 'rejected' ORDER BY id DESC LIMIT 1",
    [seller.role, seller.id],
  );
  return d?.doc_number ?? null;
}

export type CaRequest = { id: number; service: string; contact_phone: string; preferred_time: string | null; notes: string | null; status: string; assigned_to: string | null; created_at: string };

export async function listCaRequests(seller: Pick<Seller, "role" | "id">): Promise<CaRequest[]> {
  return query<CaRequest>(
    "SELECT id, service, contact_phone, preferred_time, notes, status, assigned_to, created_at FROM ca_requests WHERE seller_role = ? AND seller_id = ? ORDER BY id DESC LIMIT 20",
    [seller.role, seller.id],
  );
}

/** Indian financial year (April–March) containing `d`. */
export function financialYear(d = new Date()) {
  const startYear = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { label: `FY ${startYear}–${String(startYear + 1).slice(2)}`, start: `${startYear}-04-01`, end: `${startYear + 1}-04-01`, startYear };
}

export type TurnoverMonth = { ym: string; label: string; marketplace: number; offline: number };
export type TurnoverEntry = { id: number; entry_date: string; amount: number; channel: string; note: string | null };

/** Turnover this financial year: delivered Sky Brand orders of the seller's products + sales logged elsewhere. */
export async function turnover(seller: Pick<Seller, "role" | "id">) {
  const fy = financialYear();
  const f = sellerProductFilter(seller);
  const [market, offline, entries] = await Promise.all([
    query<{ ym: string; amt: number }>(
      `SELECT DATE_FORMAT(o.date_created, '%Y-%m') AS ym, SUM(COALESCE(NULLIF(oi.total, 0), oi.price * oi.quantity)) AS amt
       FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id
       WHERE ${f.sql} AND o.status = 4 AND o.date_created >= ? AND o.date_created < ?
       GROUP BY ym`,
      [...f.params, fy.start, fy.end],
    ),
    query<{ ym: string; amt: number }>(
      `SELECT DATE_FORMAT(entry_date, '%Y-%m') AS ym, SUM(amount) AS amt FROM seller_turnover_entries
       WHERE seller_role = ? AND seller_id = ? AND entry_date >= ? AND entry_date < ? GROUP BY ym`,
      [seller.role, seller.id, fy.start, fy.end],
    ),
    query<TurnoverEntry>(
      `SELECT id, entry_date, amount, channel, note FROM seller_turnover_entries
       WHERE seller_role = ? AND seller_id = ? AND entry_date >= ? AND entry_date < ? ORDER BY entry_date DESC, id DESC LIMIT 12`,
      [seller.role, seller.id, fy.start, fy.end],
    ),
  ]);
  const months: TurnoverMonth[] = [];
  for (let k = 0; k < 12; k++) {
    const d = new Date(fy.startYear, 3 + k, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    months.push({
      ym,
      label: d.toLocaleDateString("en-IN", { month: "short" }),
      marketplace: Number(market.find((m) => m.ym === ym)?.amt ?? 0),
      offline: Number(offline.find((m) => m.ym === ym)?.amt ?? 0),
    });
  }
  const marketplaceTotal = months.reduce((s, m) => s + m.marketplace, 0);
  const offlineTotal = months.reduce((s, m) => s + m.offline, 0);
  return { fy, months, marketplaceTotal, offlineTotal, total: marketplaceTotal + offlineTotal, entries: entries.map((e) => ({ ...e, amount: Number(e.amount) })) };
}
