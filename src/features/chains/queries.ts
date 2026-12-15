import "server-only";
import { one, query } from "@/lib/db";
import { MLM_SHOP_TYPE_ID } from "@/features/accounts/vendors";

// Admin views that group the partner chains: franchise (f_distributor_list), B2B sellers (vendor_list), retail sellers (b_vendor_list) and
// entrepreneurs (eb_vendor_list). Read-only SQL over the legacy tables; passwords and full ID/bank numbers are never selected.

export type Page<T> = { rows: T[]; total: number };
const like = (q?: string) => `%${(q ?? "").trim().replace(/[%_]/g, "")}%`;
const lim = (page: number, size: number, all?: boolean) => (all ? "LIMIT 5000" : `LIMIT ${Math.max(1, size)} OFFSET ${(Math.max(1, page) - 1) * Math.max(1, size)}`);

/* ── Franchise ─────────────────────────────────────────────────────────────────────── */
export type FranchiseRow = {
  id: number; franchisee_code: string | null; name: string; franchise_name: string | null; franchise_type: string | null; franchise_territory: string | null;
  outlet_city: string | null; outlet_state: string | null; approval_status: string; is_active: number; is_verified: number;
  royalty_percentage: number | null; minimum_monthly_target: number | null; outstanding_balance: number | null; credit_limit: number | null;
  agreement_valid_until: string | null; registration_date: string | null; mobile: string | null; email: string | null;
};
export type FranchiseFilter = { q?: string; status?: string; type?: string; state?: string; page?: number; pageSize?: number; all?: boolean };

function franchiseWhere(f: FranchiseFilter) {
  const w: string[] = ["1 = 1"]; const p: unknown[] = [];
  if (f.q?.trim()) { w.push("(name LIKE ? OR franchise_name LIKE ? OR franchisee_code LIKE ? OR email LIKE ? OR mobile LIKE ? OR outlet_city LIKE ?)"); const l = like(f.q); p.push(l, l, l, l, l, l); }
  if (f.status) { w.push("approval_status = ?"); p.push(f.status); }
  if (f.type) { w.push("franchise_type = ?"); p.push(f.type); }
  if (f.state?.trim()) { w.push("(outlet_state LIKE ? OR territory_states LIKE ?)"); p.push(like(f.state), like(f.state)); }
  return { sql: w.join(" AND "), params: p };
}

export async function listFranchises(f: FranchiseFilter): Promise<Page<FranchiseRow>> {
  const w = franchiseWhere(f);
  const [rows, t] = await Promise.all([
    query<FranchiseRow>(
      `SELECT id, franchisee_code, name, franchise_name, franchise_type, franchise_territory, outlet_city, outlet_state, approval_status, is_active, is_verified,
              royalty_percentage, minimum_monthly_target, outstanding_balance, credit_limit, agreement_valid_until, registration_date, mobile, email
         FROM f_distributor_list WHERE ${w.sql} ORDER BY (approval_status = 'pending') DESC, id DESC ${lim(f.page ?? 1, f.pageSize ?? 25, f.all)}`, w.params),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM f_distributor_list WHERE ${w.sql}`, w.params),
  ]);
  return { rows, total: t?.n ?? 0 };
}

export async function franchiseCounts() {
  const r = await one<{ total: number; pending: number; approved: number; suspended: number; expiring: number; outstanding: number }>(
    `SELECT COUNT(*) AS total, SUM(approval_status = 'pending') AS pending, SUM(approval_status = 'approved') AS approved, SUM(approval_status IN ('suspended','rejected')) AS suspended,
            SUM(approval_status = 'approved' AND agreement_valid_until IS NOT NULL AND agreement_valid_until < DATE_ADD(CURDATE(), INTERVAL 60 DAY)) AS expiring,
            COALESCE(SUM(outstanding_balance), 0) AS outstanding FROM f_distributor_list`);
  return { total: Number(r?.total ?? 0), pending: Number(r?.pending ?? 0), approved: Number(r?.approved ?? 0), suspended: Number(r?.suspended ?? 0), expiring: Number(r?.expiring ?? 0), outstanding: Number(r?.outstanding ?? 0) };
}

export type FranchiseDetail = FranchiseRow & {
  franchisee_id: string | null; alternate_mobile: string | null; franchise_category: string | null;
  gst_number: string | null; pan_last4: string | null; aadhaar_last4: string | null; bank_last4: string | null; bank_name: string | null; bank_ifsc_code: string | null; upi_id: string | null;
  franchise_agreement_number: string | null; franchise_agreement_date: string | null; franchise_agreement_document: string | null; agreement_valid_from: string | null;
  gst_certificate: string | null; pan_image: string | null; aadhaar_image: string | null; business_license_image: string | null; shop_license_image: string | null; fssai_license_image: string | null;
  initial_investment: number | null; security_deposit: number | null; territory_pincodes: string | null; territory_cities: string | null; territory_states: string | null;
  outlet_type: string | null; outlet_area_sqft: number | null; outlet_ownership: string | null; monthly_rent: number | null; outlet_address: string | null; staff_count: number | null; manager_name: string | null;
  payment_terms: string | null; subscription_plan: string | null; subscription_end: string | null; rejection_reason: string | null; approval_date: string | null; last_login_at: string | null;
};

export async function getFranchise(id: number): Promise<FranchiseDetail | null> {
  const r = await one<FranchiseDetail>(
    `SELECT id, franchisee_id, franchisee_code, name, mobile, alternate_mobile, email, franchise_name, franchise_type, franchise_category, franchise_territory,
            gst_number, RIGHT(pan_number, 4) AS pan_last4, RIGHT(aadhaar_number, 4) AS aadhaar_last4, RIGHT(bank_account_number, 4) AS bank_last4, bank_name, bank_ifsc_code, upi_id,
            franchise_agreement_number, franchise_agreement_date, franchise_agreement_document, agreement_valid_from, agreement_valid_until,
            gst_certificate, pan_image, aadhaar_image, business_license_image, shop_license_image, fssai_license_image,
            initial_investment, royalty_percentage, minimum_monthly_target, security_deposit, credit_limit, outstanding_balance, payment_terms,
            territory_pincodes, territory_cities, territory_states, outlet_type, outlet_area_sqft, outlet_ownership, monthly_rent, outlet_address, outlet_city, outlet_state,
            staff_count, manager_name, subscription_plan, subscription_end, is_verified, is_active, approval_status, approval_date, rejection_reason, last_login_at, registration_date
       FROM f_distributor_list WHERE id = ?`, [id]);
  return r ?? null;
}

/* ── B2B sellers (vendor_list) ───────────────────────────────────────────────────── */
export type VendorRow = { id: number; code: string | null; shop_name: string; shop_owner: string | null; email: string | null; contact: string | null; plans: string | null; status: number; products: number; date_created: string | null };
export type SellerFilter = { q?: string; status?: string; kind?: string; page?: number; pageSize?: number; all?: boolean };

export async function listVendors(f: SellerFilter): Promise<Page<VendorRow>> {
  const w = [`delete_flag = 0`, `shop_type_id <> ${MLM_SHOP_TYPE_ID}`]; const p: unknown[] = [];
  if (f.q?.trim()) { w.push("(shop_name LIKE ? OR shop_owner LIKE ? OR code LIKE ? OR email LIKE ? OR contact LIKE ?)"); const l = like(f.q); p.push(l, l, l, l, l); }
  if (f.status === "active") w.push("status = 1"); else if (f.status === "paused") w.push("status = 0");
  const where = w.join(" AND ");
  const [rows, t] = await Promise.all([
    query<VendorRow>(
      `SELECT v.id, v.code, v.shop_name, v.shop_owner, v.email, v.contact, v.plans, v.status, v.date_created,
              (SELECT COUNT(*) FROM product_list pl WHERE pl.vendor_id = v.id AND pl.delete_flag = 0) AS products
         FROM vendor_list v WHERE ${where} ORDER BY v.id DESC ${lim(f.page ?? 1, f.pageSize ?? 25, f.all)}`, p),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM vendor_list WHERE ${where}`, p),
  ]);
  return { rows, total: t?.n ?? 0 };
}

/* ── Retail sellers (b_vendor_list) ──────────────────────────────────────────────── */
export type RetailerRow = { id: number; name: string; company_name: string | null; email: string | null; mobile: string | null; business_type: string | null; subscription_type: string | null; is_verified: number; is_active: number; products: number; registration_date: string | null };

export async function listRetailers(f: SellerFilter): Promise<Page<RetailerRow>> {
  const w = ["1 = 1"]; const p: unknown[] = [];
  if (f.q?.trim()) { w.push("(name LIKE ? OR company_name LIKE ? OR email LIKE ? OR mobile LIKE ? OR company_city LIKE ?)"); const l = like(f.q); p.push(l, l, l, l, l); }
  if (f.status === "active") w.push("is_active = 1"); else if (f.status === "paused") w.push("is_active = 0"); else if (f.status === "unverified") w.push("is_verified = 0");
  if (f.kind) { w.push("business_type = ?"); p.push(f.kind); }
  const where = w.join(" AND ");
  const [rows, t] = await Promise.all([
    query<RetailerRow>(
      `SELECT b.id, b.name, b.company_name, b.email, b.mobile, b.business_type, b.subscription_type, b.is_verified, b.is_active, b.registration_date,
              (SELECT COUNT(*) FROM product_list pl WHERE pl.b_vendor_id = b.id AND pl.delete_flag = 0) AS products
         FROM b_vendor_list b WHERE ${where} ORDER BY (b.is_verified = 0) DESC, b.id DESC ${lim(f.page ?? 1, f.pageSize ?? 25, f.all)}`, p),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM b_vendor_list WHERE ${where}`, p),
  ]);
  return { rows, total: t?.n ?? 0 };
}

/* ── Entrepreneurs (eb_vendor_list) — the B2C chain ────────────────────────────────── */
export type EntrepreneurRow = { id: number; name: string; business_name: string | null; email: string | null; mobile: string | null; sky_plan: string | null; business_type: string | null; is_verified: number; is_active: number; products: number; registration_date: string | null };

export async function listEntrepreneurs(f: SellerFilter): Promise<Page<EntrepreneurRow>> {
  const w = ["1 = 1"]; const p: unknown[] = [];
  if (f.q?.trim()) { w.push("(name LIKE ? OR business_name LIKE ? OR email LIKE ? OR mobile LIKE ? OR business_city LIKE ?)"); const l = like(f.q); p.push(l, l, l, l, l); }
  if (f.status === "active") w.push("is_active = 1"); else if (f.status === "paused") w.push("is_active = 0");
  if (f.kind) { w.push("sky_plan = ?"); p.push(f.kind); }
  const where = w.join(" AND ");
  const [rows, t] = await Promise.all([
    query<EntrepreneurRow>(
      `SELECT e.id, e.name, e.business_name, e.email, e.mobile, e.sky_plan, e.business_type, e.is_verified, e.is_active, e.registration_date,
              (SELECT COUNT(*) FROM product_list pl WHERE pl.eb_vendor_id = e.id AND pl.delete_flag = 0) AS products
         FROM eb_vendor_list e WHERE ${where} ORDER BY e.id DESC ${lim(f.page ?? 1, f.pageSize ?? 25, f.all)}`, p),
    one<{ n: number }>(`SELECT COUNT(*) AS n FROM eb_vendor_list WHERE ${where}`, p),
  ]);
  return { rows, total: t?.n ?? 0 };
}

/** One-line headcount for every chain, shown at the top of the three management pages. */
export async function chainTotals() {
  const r = await one<Record<string, number>>(
    `SELECT (SELECT COUNT(*) FROM f_distributor_list) AS franchise,
            (SELECT COUNT(*) FROM vendor_list WHERE delete_flag = 0 AND shop_type_id <> ${MLM_SHOP_TYPE_ID}) AS b2b,
            (SELECT COUNT(*) FROM b_vendor_list) AS retail,
            (SELECT COUNT(*) FROM eb_vendor_list) AS entrepreneurs,
            (SELECT COUNT(*) FROM m_vendor_list) AS network,
            (SELECT COUNT(*) FROM sky_pros WHERE deleted_at IS NULL) AS pros`);
  return { franchise: Number(r?.franchise ?? 0), b2b: Number(r?.b2b ?? 0), retail: Number(r?.retail ?? 0), entrepreneurs: Number(r?.entrepreneurs ?? 0), network: Number(r?.network ?? 0), pros: Number(r?.pros ?? 0) };
}
