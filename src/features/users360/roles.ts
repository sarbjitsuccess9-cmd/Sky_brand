// Every kind of account the 360 console can open, and how each one is stored. Pure data — safe in client code.
// Table / column names are constants (never user input), so building SQL from them is safe.
export type UserRole = "customer" | "entrepreneur" | "vendor" | "retailer" | "network" | "franchise" | "admin";
export const USER_ROLES: UserRole[] = ["customer", "entrepreneur", "vendor", "retailer", "network", "franchise", "admin"];

export type RoleDef = {
  role: UserRole;
  label: string;
  badge: string; // short pill text
  tone: "brand" | "ok" | "warn" | "sale" | "dark" | "muted";
  table: string;
  /** admin permission module that governs writes on this kind of account */
  module: string;
  name: string; // SQL → display name
  email: string; // SQL
  mobile: string; // SQL ('' when none)
  business: string; // SQL → business / shop name or NULL
  code: string; // SQL → member / referral / customer code
  active: string; // SQL → 1 when the account may sign in
  created: string; // SQL → joined at
  lastLogin: string; // SQL → last login or NULL
  scope: string; // rows that exist at all
  /** SQL fragment (no WHERE) that suspends / reactivates; `?` is not used — it is a constant pair */
  suspend: string | null;
  reactivate: string | null;
};

export const ROLE_DEFS: Record<UserRole, RoleDef> = {
  customer: {
    role: "customer", label: "Shopper", badge: "Shopper", tone: "brand", table: "client_list", module: "customers",
    name: "TRIM(CONCAT_WS(' ', firstname, lastname))", email: "email", mobile: "COALESCE(contact, '')", business: "NULL", code: "code",
    active: "(status = 1 AND delete_flag = 0)", created: "date_created", lastLogin: "NULL", scope: "1 = 1",
    suspend: "status = 0", reactivate: "status = 1",
  },
  entrepreneur: {
    role: "entrepreneur", label: "Entrepreneur", badge: "Entrepreneur", tone: "ok", table: "eb_vendor_list", module: "entrepreneurs",
    name: "name", email: "email", mobile: "COALESCE(mobile, '')", business: "NULLIF(business_name, '')", code: "user_id",
    active: "is_active", created: "registration_date", lastLogin: "last_login_at", scope: "1 = 1",
    suspend: "is_active = 0", reactivate: "is_active = 1",
  },
  vendor: {
    role: "vendor", label: "B2B seller", badge: "B2B seller", tone: "warn", table: "vendor_list", module: "sellers",
    name: "COALESCE(NULLIF(shop_owner, ''), shop_name)", email: "IF(email IN ('', '0'), COALESCE(username, ''), email)", mobile: "COALESCE(contact, '')",
    business: "NULLIF(shop_name, '')", code: "code", active: "(status = 1 AND delete_flag = 0)", created: "date_created", lastLogin: "NULL",
    scope: "1 = 1", suspend: "status = 0", reactivate: "status = 1",
  },
  retailer: {
    role: "retailer", label: "Retail seller", badge: "Retail seller", tone: "warn", table: "b_vendor_list", module: "sellers",
    name: "name", email: "email", mobile: "COALESCE(mobile, '')", business: "NULLIF(company_name, '')", code: "user_id",
    active: "is_active", created: "registration_date", lastLogin: "last_login_at", scope: "1 = 1",
    suspend: "is_active = 0", reactivate: "is_active = 1",
  },
  network: {
    role: "network", label: "Network member", badge: "Network", tone: "dark", table: "m_vendor_list", module: "network",
    name: "name", email: "COALESCE(email, '')", mobile: "COALESCE(mobile, '')", business: "NULL", code: "user_id",
    active: "(is_active = 1 AND is_blocked = 0)", created: "registration_date", lastLogin: "last_login_at", scope: "1 = 1",
    suspend: "is_blocked = 1", reactivate: "is_blocked = 0, block_reason = NULL",
  },
  franchise: {
    role: "franchise", label: "Franchise owner", badge: "Franchise", tone: "sale", table: "f_distributor_list", module: "network",
    name: "name", email: "email", mobile: "COALESCE(mobile, '')", business: "NULLIF(franchise_name, '')", code: "COALESCE(franchisee_code, user_id)",
    active: "(is_active = 1 AND approval_status NOT IN ('rejected', 'suspended'))", created: "registration_date", lastLogin: "last_login_at", scope: "1 = 1",
    suspend: "approval_status = 'suspended'", reactivate: "approval_status = 'approved'",
  },
  admin: {
    role: "admin", label: "Sky staff", badge: "Staff", tone: "muted", table: "users", module: "staff",
    name: "TRIM(CONCAT_WS(' ', firstname, lastname))", email: "COALESCE(email, '')", mobile: "''", business: "NULL", code: "username",
    active: "(status = 1)", created: "date_added", lastLogin: "last_login", scope: "1 = 1", suspend: null, reactivate: null,
  },
};

export const isUserRole = (v: unknown): v is UserRole => typeof v === "string" && (USER_ROLES as string[]).includes(v);
/** URL segment → role ("staff" is accepted as an alias for admin). */
export const parseRole = (v: string): UserRole | null => (v === "staff" ? "admin" : isUserRole(v) ? v : null);
export const userHref = (role: string, id: number | string, tab?: string) => `/admin/users/${role}/${id}${tab && tab !== "overview" ? `?tab=${tab}` : ""}`;

/** Roles that own products (product_list owner column). */
export const OWNER_COLUMN: Partial<Record<UserRole, string>> = { entrepreneur: "eb_vendor_id", vendor: "vendor_id", retailer: "b_vendor_id" };
export const SELLING_ROLES: UserRole[] = ["entrepreneur", "vendor", "retailer"];

export const maskEmail = (e: string | null | undefined) => {
  const s = String(e ?? "");
  const at = s.indexOf("@");
  if (at < 1) return s ? "•••" : "";
  return `${s[0]}${"•".repeat(Math.max(2, Math.min(6, at - 1)))}${s.slice(at)}`;
};
export const maskPhone = (p: string | null | undefined) => {
  const d = String(p ?? "").replace(/\D/g, "");
  if (d.length < 6) return d ? "•••" : "";
  return `${"•".repeat(d.length - 3)}${d.slice(-3)}`;
};
/** keep the last 4 characters */
export const maskId = (v: string | null | undefined) => {
  const s = String(v ?? "").trim();
  if (!s) return "";
  return s.length <= 4 ? "••••" : `${"•".repeat(s.length - 4)}${s.slice(-4)}`;
};
