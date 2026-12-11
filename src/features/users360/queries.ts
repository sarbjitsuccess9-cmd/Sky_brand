import "server-only";
import { one, query } from "@/lib/db";
import { maskEmail, maskId, maskPhone, ROLE_DEFS, USER_ROLES, type UserRole } from "./roles";

/* ── Search: one box, every kind of account ────────────────────────────────────────────── */
export type Candidate = {
  role: UserRole; id: number; name: string; email: string; mobile: string; business: string | null; code: string | null;
  active: boolean; created: string | null; matched: string[];
};
type MiniRow = { id: number; name: string | null; email: string | null; mobile: string | null; business: string | null; code: string | null; active: number | null; created: string | null; last_login: string | null };

const MINI = (r: UserRole) => {
  const d = ROLE_DEFS[r];
  return `SELECT id, ${d.name} AS name, ${d.email} AS email, ${d.mobile} AS mobile, ${d.business} AS business, ${d.code} AS code, ${d.active} AS active, ${d.created} AS created, ${d.lastLogin} AS last_login FROM ${d.table}`;
};
const toCandidate = (role: UserRole, r: MiniRow, matched: string[]): Candidate => ({
  role, id: Number(r.id), name: (r.name ?? "").trim() || "(no name)", email: r.email ?? "", mobile: r.mobile ?? "", business: r.business, code: r.code,
  active: Number(r.active) === 1, created: r.created, matched,
});

export async function miniProfile(role: UserRole, id: number): Promise<Candidate | null> {
  const r = await one<MiniRow>(`${MINI(role)} WHERE id = ? AND ${ROLE_DEFS[role].scope}`, [id]);
  return r ? toCandidate(role, r, []) : null;
}

const esc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function searchUsers(raw: string, opts: { roles?: UserRole[]; limit?: number } = {}): Promise<Candidate[]> {
  const q = raw.trim().slice(0, 80);
  if (q.length < 1) return [];
  const limit = opts.limit ?? 12;
  const roles = opts.roles ?? USER_ROLES;
  const idMatch = /^(?:id\s*[:#]?\s*|#)?(\d{1,9})$/i.exec(q);
  const idNum = idMatch ? Number(idMatch[1]) : null;
  const digits = q.replace(/\D/g, "");
  const phoneLike = /^[+\d\s()-]+$/.test(q) && digits.length >= 5;
  const like = `%${esc(q)}%`;
  const found = new Map<string, Candidate>();
  const add = (c: Candidate) => {
    const k = `${c.role}:${c.id}`;
    const prev = found.get(k);
    if (prev) prev.matched = [...new Set([...prev.matched, ...c.matched])];
    else found.set(k, c);
  };

  await Promise.all(
    roles.map(async (role) => {
      const d = ROLE_DEFS[role];
      const conds: string[] = [];
      const params: unknown[] = [];
      if (idNum !== null) (conds.push("id = ?"), params.push(idNum));
      conds.push(`${d.email} LIKE ?`);
      params.push(like);
      if (phoneLike) {
        conds.push(`REPLACE(REPLACE(REPLACE(REPLACE(${d.mobile}, ' ', ''), '-', ''), '+', ''), '(', '') LIKE ?`);
        params.push(`%${digits.slice(-10)}%`);
      }
      if (!phoneLike && idNum === null) {
        conds.push(`${d.name} LIKE ?`);
        params.push(like);
        if (d.business !== "NULL") (conds.push(`${d.business} LIKE ?`), params.push(like));
        conds.push(`${d.code} LIKE ?`);
        params.push(`${esc(q)}%`);
      } else if (idNum !== null) {
        conds.push(`${d.code} = ?`);
        params.push(q);
      }
      const rows = await query<MiniRow>(`${MINI(role)} WHERE ${d.scope} AND (${conds.join(" OR ")}) ORDER BY id DESC LIMIT ?`, [...params, limit]).catch(() => []);
      const lq = q.toLowerCase();
      for (const r of rows) {
        const m: string[] = [];
        if (idNum !== null && Number(r.id) === idNum) m.push("User ID");
        if ((r.email ?? "").toLowerCase().includes(lq)) m.push("E-mail");
        if (phoneLike && String(r.mobile ?? "").replace(/\D/g, "").includes(digits.slice(-10))) m.push("Mobile");
        if ((r.name ?? "").toLowerCase().includes(lq)) m.push("Name");
        if ((r.business ?? "").toLowerCase().includes(lq)) m.push("Business");
        if ((r.code ?? "").toLowerCase().startsWith(lq) || (r.code ?? "").toLowerCase() === lq) m.push("Member / referral code");
        add(toCandidate(role, r, m.length ? m : ["Match"]));
      }
    }),
  );

  // Order code (SKY-2601): the buyer and everyone who sold something on that order.
  if (q.length >= 3 && /[a-z]/i.test(q) && /\d/.test(q)) {
    const orders = await query<{ id: number; code: string; client_id: number | null; user_type: string | null; source_user_id: string | null; source: string | null }>(
      "SELECT id, code, client_id, user_type, source_user_id, source FROM order_list WHERE code LIKE ? ORDER BY id DESC LIMIT 5",
      [`${esc(q.replace(/\s+/g, ""))}%`],
    ).catch(() => []);
    for (const o of orders) {
      const refs: { role: UserRole; id: number; why: string }[] = [];
      if (o.client_id) refs.push({ role: "customer", id: Number(o.client_id), why: `Buyer on order ${o.code}` });
      const mlm = await query<{ member_id: number }>("SELECT member_id FROM mlm_orders WHERE order_id = ?", [o.id]).catch(() => []);
      for (const m of mlm) refs.push({ role: "network", id: Number(m.member_id), why: `Network buyer on order ${o.code}` });
      const sid = Number(o.source_user_id);
      if (o.source === "storefront" && sid) refs.push({ role: "entrepreneur", id: sid, why: `Store owner on order ${o.code}` });
      const owners = await query<{ eb: number | null; v: number | null; b: number | null }>(
        "SELECT DISTINCT p.eb_vendor_id AS eb, p.vendor_id AS v, p.b_vendor_id AS b FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE oi.order_id = ?",
        [o.id],
      ).catch(() => []);
      for (const w of owners) {
        if (w.eb) refs.push({ role: "entrepreneur", id: Number(w.eb), why: `Seller on order ${o.code}` });
        if (w.v) refs.push({ role: "vendor", id: Number(w.v), why: `Seller on order ${o.code}` });
        if (w.b) refs.push({ role: "retailer", id: Number(w.b), why: `Seller on order ${o.code}` });
      }
      for (const ref of refs.filter((x) => roles.includes(x.role))) {
        const c = await miniProfile(ref.role, ref.id);
        if (c) add({ ...c, matched: [ref.why] });
      }
    }
  }

  const rank = (c: Candidate) => (c.matched.includes("User ID") ? 0 : c.matched.some((m) => m.startsWith("Buyer") || m.startsWith("Network") || m.startsWith("Seller") || m.startsWith("Store")) ? 1 : c.matched.includes("E-mail") || c.matched.includes("Mobile") ? 2 : 3);
  return [...found.values()].sort((a, b) => rank(a) - rank(b) || (a.name < b.name ? -1 : 1)).slice(0, 60);
}

/* ── Profile: grouped facts. Sensitive values arrive masked and carry a reveal key. ─────────── */
export type Fact = { label: string; value: string; reveal?: string; mono?: boolean; wide?: boolean };
export type FactGroup = { title: string; facts: Fact[] };
export type Profile = {
  role: UserRole; id: number; name: string; email: string; mobile: string; business: string | null; code: string | null; active: boolean; created: string | null; lastLogin: string | null;
  avatar: string | null; city: string | null; state: string | null; plan: string | null; planEnds: string | null; planSub: string | null;
  verified: boolean | null; googleLinked: boolean; groups: FactGroup[];
  userState: { suspended_at: string | null; suspend_reason: string | null; anonymised_at: string | null; merged_into_role: string | null; merged_into_id: number | null } | null;
};

type Spec = { label: string; col: string; group: string; kind?: "text" | "date" | "money" | "bool" | "email" | "phone" | "id" | "file"; reveal?: string; wide?: boolean };
const S = (group: string, label: string, col: string, kind: Spec["kind"] = "text", reveal?: string, wide?: boolean): Spec => ({ group, label, col, kind, reveal, wide });

const SPECS: Record<UserRole, Spec[]> = {
  customer: [
    S("Contact", "E-mail", "email", "email", "email"), S("Contact", "Mobile", "contact", "phone", "phone"), S("Contact", "Address", "address", "text", undefined, true),
    S("Account", "Customer code", "code"), S("Account", "Gender", "gender"), S("Account", "Joined", "date_created", "date"), S("Account", "Last updated", "date_updated", "date"),
  ],
  entrepreneur: [
    S("Contact", "E-mail", "email", "email", "email"), S("Contact", "Mobile", "mobile", "phone", "phone"), S("Contact", "E-mail verified", "email_verified_at", "date"), S("Contact", "Mobile verified", "mobile_verified_at", "date"),
    S("Business", "Business name", "business_name"), S("Business", "Type", "business_type"), S("Business", "Category", "business_category"), S("Business", "Sector", "industry_sector"),
    S("Business", "Years in business", "years_in_business"), S("Business", "Employees", "employee_count"), S("Business", "Annual turnover", "annual_turnover", "money"),
    S("Business", "Profile completion", "profile_completion_percentage"), S("Business", "Description", "business_description", "text", undefined, true),
    S("Address", "Address", "business_address", "text", undefined, true), S("Address", "City", "business_city"), S("Address", "State", "business_state"), S("Address", "PIN", "business_pincode"),
    S("KYC", "GSTIN", "gstin", "id", "gstin"), S("KYC", "PAN", "pan_number", "id", "pan"), S("KYC", "Aadhaar", "aadhaar_number", "id", "aadhaar"),
    S("KYC", "GST certificate", "gst_certificate_image", "file", "gst_file"), S("KYC", "PAN image", "pan_image", "file", "pan_file"), S("KYC", "Aadhaar image", "aadhaar_image", "file", "aadhaar_file"),
    S("Bank & payouts", "Account holder", "bank_account_holder_name"), S("Bank & payouts", "Bank", "bank_name"), S("Bank & payouts", "Account number", "bank_account_number", "id", "bank_account"),
    S("Bank & payouts", "IFSC", "bank_ifsc_code"), S("Bank & payouts", "UPI", "upi_id", "id", "upi"),
    S("Account", "User ID", "user_id"), S("Account", "Registered", "registration_date", "date"), S("Account", "Last login", "last_login_at", "date"), S("Account", "Last login IP", "last_login_ip", "id"),
    S("Account", "Verified by Sky", "is_verified", "bool"), S("Account", "Featured", "is_featured", "bool"),
  ],
  vendor: [
    S("Contact", "E-mail", "email", "email", "email"), S("Contact", "Mobile", "contact", "phone", "phone"), S("Contact", "Username", "username"),
    S("Business", "Shop name", "shop_name"), S("Business", "Owner", "shop_owner"), S("Business", "Business type", "b_type"), S("Business", "Plan", "plans"),
    S("KYC", "PAN", "pan", "id", "pan"), S("KYC", "Aadhaar", "adhaar", "id", "aadhaar"),
    S("Account", "Vendor code", "code"), S("Account", "Wallet", "wallet", "money"), S("Account", "Joined", "date_created", "date"), S("Account", "Rank", "rank"),
  ],
  retailer: [
    S("Contact", "E-mail", "email", "email", "email"), S("Contact", "Mobile", "mobile", "phone", "phone"), S("Contact", "E-mail verified", "email_verified_at", "date"), S("Contact", "Mobile verified", "mobile_verified_at", "date"),
    S("Business", "Company", "company_name"), S("Business", "Type", "business_type"), S("Business", "Category", "business_category"), S("Business", "Website", "website_url"),
    S("Address", "Address", "company_address", "text", undefined, true), S("Address", "City", "company_city"), S("Address", "State", "company_state"), S("Address", "PIN", "company_pincode"),
    S("KYC", "GSTIN", "gst_number", "id", "gstin"), S("KYC", "PAN", "pan_number", "id", "pan"), S("KYC", "Aadhaar", "aadhaar_number", "id", "aadhaar"),
    S("KYC", "GST certificate", "gst_certificate_image", "file", "gst_file"), S("KYC", "PAN image", "pan_image", "file", "pan_file"), S("KYC", "Aadhaar image", "aadhaar_image", "file", "aadhaar_file"),
    S("Bank & payouts", "Account holder", "bank_account_holder_name"), S("Bank & payouts", "Bank", "bank_name"), S("Bank & payouts", "Account number", "bank_account_number", "id", "bank_account"),
    S("Bank & payouts", "IFSC", "bank_ifsc_code"), S("Bank & payouts", "UPI", "upi_id", "id", "upi"),
    S("Account", "User ID", "user_id"), S("Account", "Registered", "registration_date", "date"), S("Account", "Last login", "last_login_at", "date"), S("Account", "Last login IP", "last_login_ip", "id"), S("Account", "Verified by Sky", "is_verified", "bool"),
  ],
  network: [
    S("Contact", "E-mail", "email", "email", "email"), S("Contact", "Mobile", "mobile", "phone", "phone"),
    S("Address", "Address", "address_line1", "text", undefined, true), S("Address", "City", "city"), S("Address", "State", "state"), S("Address", "PIN", "pincode"),
    S("KYC", "PAN", "pan_number", "id", "pan"), S("KYC", "Aadhaar", "aadhaar_number", "id", "aadhaar"), S("KYC", "KYC verified", "is_kyc_verified", "bool"),
    S("KYC", "PAN image", "pan_image", "file", "pan_file"), S("KYC", "Aadhaar image", "aadhaar_image", "file", "aadhaar_file"),
    S("Bank & payouts", "Account holder", "bank_account_holder_name"), S("Bank & payouts", "Bank", "bank_name"), S("Bank & payouts", "Account number", "bank_account_number", "id", "bank_account"),
    S("Bank & payouts", "IFSC", "bank_ifsc_code"), S("Bank & payouts", "UPI", "upi_id", "id", "upi"), S("Bank & payouts", "Nominee", "nominee_name"), S("Bank & payouts", "Nominee relation", "nominee_relation"),
    S("Account", "Member ID", "user_id"), S("Account", "Rank", "rank_name"), S("Account", "Registered", "registration_date", "date"), S("Account", "Last login", "last_login_at", "date"), S("Account", "Last login IP", "last_login_ip", "id"),
    S("Account", "Block reason", "block_reason"),
  ],
  franchise: [
    S("Contact", "E-mail", "email", "email", "email"), S("Contact", "Mobile", "mobile", "phone", "phone"), S("Contact", "Alternate mobile", "alternate_mobile", "phone", "phone2"),
    S("Business", "Franchise", "franchise_name"), S("Business", "Type", "franchise_type"), S("Business", "Category", "franchise_category"), S("Business", "Territory", "franchise_territory"),
    S("Business", "Agreement no.", "franchise_agreement_number"), S("Business", "Agreement valid until", "agreement_valid_until", "date"), S("Business", "Initial investment", "initial_investment", "money"), S("Business", "Royalty %", "royalty_percentage"),
    S("Address", "Outlet address", "outlet_address", "text", undefined, true), S("Address", "City", "outlet_city"), S("Address", "State", "outlet_state"), S("Address", "PIN", "outlet_pincode"),
    S("KYC", "GSTIN", "gst_number", "id", "gstin"), S("KYC", "PAN", "pan_number", "id", "pan"), S("KYC", "Aadhaar", "aadhaar_number", "id", "aadhaar"),
    S("KYC", "PAN image", "pan_image", "file", "pan_file"), S("KYC", "Aadhaar image", "aadhaar_image", "file", "aadhaar_file"),
    S("Bank & payouts", "Account holder", "bank_account_holder_name"), S("Bank & payouts", "Bank", "bank_name"), S("Bank & payouts", "Account number", "bank_account_number", "id", "bank_account"),
    S("Bank & payouts", "IFSC", "bank_ifsc_code"), S("Bank & payouts", "UPI", "upi_id", "id", "upi"),
    S("Account", "Franchise code", "franchisee_code"), S("Account", "Approval", "approval_status"), S("Account", "Verified", "is_verified", "bool"), S("Account", "Registered", "registration_date", "date"), S("Account", "Last login", "last_login_at", "date"),
  ],
  admin: [S("Contact", "E-mail", "email", "email", "email"), S("Account", "Username", "username"), S("Account", "Staff type", "user_type"), S("Account", "Joined", "date_added", "date"), S("Account", "Last login", "last_login", "date")],
};

/** Which column holds each revealable value (whitelist — the reveal action never takes a column name from the browser). */
export const REVEAL_COLUMNS = (role: UserRole): Record<string, { col: string; kind: "text" | "file" }> => {
  const out: Record<string, { col: string; kind: "text" | "file" }> = {};
  for (const s of SPECS[role]) if (s.reveal) out[s.reveal] = { col: s.col, kind: s.kind === "file" ? "file" : "text" };
  return out;
};

const fmtDate = (v: unknown) => (v ? String(v).slice(0, 10) : "");
function show(s: Spec, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  switch (s.kind) {
    case "date": return fmtDate(v);
    case "money": return `₹${Number(v).toLocaleString("en-IN")}`;
    case "bool": return Number(v) === 1 ? "Yes" : "No";
    case "email": return maskEmail(String(v));
    case "phone": return maskPhone(String(v));
    case "file": return "On file";
    case "id": return s.reveal ? maskId(String(v)) : String(v);
    default: return String(v);
  }
}

export async function getProfile(role: UserRole, id: number): Promise<Profile | null> {
  const d = ROLE_DEFS[role];
  const row = await one<Record<string, unknown>>(`SELECT * FROM ${d.table} WHERE id = ? AND ${d.scope}`, [id]);
  if (!row) return null;
  const mini = await miniProfile(role, id);
  if (!mini) return null;
  const groups = new Map<string, Fact[]>();
  for (const s of SPECS[role]) {
    const v = row[s.col];
    const text = show(s, v);
    if (!text && !s.reveal) continue;
    if (!text) continue;
    (groups.get(s.group) ?? groups.set(s.group, []).get(s.group)!).push({ label: s.label, value: text, reveal: s.reveal, mono: s.kind === "id" || s.kind === "phone", wide: s.wide });
  }
  const order = ["Contact", "Business", "Address", "KYC", "Bank & payouts", "Account"];
  const sp = await one<NonNullable<Profile["userState"]>>("SELECT suspended_at, suspend_reason, anonymised_at, merged_into_role, merged_into_id FROM sky_user_state WHERE user_role = ? AND user_id = ?", [role, id]);
  const str = (k: string) => (row[k] === null || row[k] === undefined || row[k] === "" ? null : String(row[k]));
  return {
    ...mini,
    avatar: str("profile_image") ?? str("avatar") ?? str("avatar_url"),
    city: str("business_city") ?? str("company_city") ?? str("city") ?? str("outlet_city"),
    state: str("business_state") ?? str("company_state") ?? str("state") ?? str("outlet_state"),
    plan: role === "entrepreneur" ? str("sky_plan") ?? str("subscription_plan") : role === "franchise" ? str("subscription_plan") : role === "retailer" ? str("subscription_type") : role === "vendor" ? str("plans") : null,
    planEnds: str("subscription_end_date") ?? str("subscription_end"),
    planSub: str("subscription_id"),
    verified: role === "network" ? Number(row.is_kyc_verified) === 1 : row.is_verified === undefined ? null : Number(row.is_verified) === 1,
    googleLinked: Boolean(str("google_id")),
    groups: order.filter((g) => groups.has(g)).map((g) => ({ title: g, facts: groups.get(g)! })),
    userState: sp,
    lastLogin: d.lastLogin === "NULL" ? null : str(d.lastLogin),
  };
}
