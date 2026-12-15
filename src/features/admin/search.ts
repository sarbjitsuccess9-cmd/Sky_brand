import "server-only";
import { query } from "@/lib/db";
import { hasPerm, type StaffAccess } from "./rbac";
import { staffRowSql } from "./staff/legacy";

/**
 * Global admin search (command palette): people of every type by id / e-mail / mobile / name / business, plus orders by code.
 * People link to `/admin/users/[role]/[id]` (the User 360 page, built by workstream CS). `role` is the session role name:
 * customer | entrepreneur | vendor | retailer | network | franchise | admin.
 */
export type PersonHit = { kind: "person" | "order"; role?: string; id: number; title: string; sub: string; badge: string; href: string; fallbackHref?: string };

const clean = (q: string) => q.trim().slice(0, 80);

export async function searchEverything(raw: string, a: StaffAccess): Promise<PersonHit[]> {
  const q = clean(raw);
  if (q.length < 2 && !/^\d+$/.test(q)) return [];
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const digits = q.replace(/\D/g, "");
  const mobLike = digits.length >= 4 ? `%${digits}%` : "\u0000never";
  const numeric = /^\d+$/.test(q) ? Number(q) : -1;
  const can = (mod: string) => hasPerm(a, mod, "view") || hasPerm(a, "users360", "view");
  const jobs: Promise<PersonHit[]>[] = [];

  if (can("customers"))
    jobs.push(
      query<{ id: number; name: string; email: string | null; contact: string | null }>(
        `SELECT id, TRIM(CONCAT(firstname,' ',lastname)) AS name, email, contact FROM client_list
         WHERE delete_flag = 0 AND (id = ? OR CONCAT(firstname,' ',lastname) LIKE ? OR email LIKE ? OR REPLACE(REPLACE(contact,' ',''),'-','') LIKE ?) ORDER BY id DESC LIMIT 5`,
        [numeric, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "customer", id: x.id, title: x.name || `Customer #${x.id}`, sub: [x.email, x.contact].filter(Boolean).join(" · "), badge: "Customer", href: `/admin/users/customer/${x.id}` }))),
    );
  if (can("entrepreneurs"))
    jobs.push(
      query<{ id: number; name: string; business_name: string | null; email: string | null; mobile: string | null }>(
        `SELECT id, name, business_name, email, mobile FROM eb_vendor_list
         WHERE id = ? OR name LIKE ? OR business_name LIKE ? OR email LIKE ? OR REPLACE(REPLACE(mobile,' ',''),'-','') LIKE ? ORDER BY id DESC LIMIT 5`,
        [numeric, like, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "entrepreneur", id: x.id, title: x.business_name || x.name, sub: [x.name, x.email, x.mobile].filter(Boolean).join(" · "), badge: "Entrepreneur", href: `/admin/users/entrepreneur/${x.id}`, fallbackHref: `/admin/entrepreneurs/${x.id}` }))),
    );
  if (can("sellers")) {
    jobs.push(
      query<{ id: number; shop_name: string | null; email: string | null; contact: string | null }>(
        `SELECT id, shop_name, email, contact FROM vendor_list WHERE id = ? OR shop_name LIKE ? OR email LIKE ? OR REPLACE(REPLACE(contact,' ',''),'-','') LIKE ? ORDER BY id DESC LIMIT 4`,
        [numeric, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "vendor", id: x.id, title: x.shop_name || `Seller #${x.id}`, sub: [x.email, x.contact].filter(Boolean).join(" · "), badge: "B2B seller", href: `/admin/users/vendor/${x.id}` }))),
    );
    jobs.push(
      query<{ id: number; name: string | null; company_name: string | null; email: string | null; mobile: string | null }>(
        `SELECT id, name, company_name, email, mobile FROM b_vendor_list WHERE id = ? OR name LIKE ? OR company_name LIKE ? OR email LIKE ? OR REPLACE(REPLACE(mobile,' ',''),'-','') LIKE ? ORDER BY id DESC LIMIT 4`,
        [numeric, like, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "retailer", id: x.id, title: x.company_name || x.name || `Retailer #${x.id}`, sub: [x.name, x.email, x.mobile].filter(Boolean).join(" · "), badge: "Retail seller", href: `/admin/users/retailer/${x.id}` }))),
    );
  }
  if (can("network")) {
    jobs.push(
      query<{ id: number; name: string | null; email: string | null; mobile: string | null }>(
        `SELECT id, name, email, mobile FROM m_vendor_list WHERE id = ? OR name LIKE ? OR email LIKE ? OR REPLACE(REPLACE(mobile,' ',''),'-','') LIKE ? ORDER BY id DESC LIMIT 4`,
        [numeric, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "network", id: x.id, title: x.name || `Member #${x.id}`, sub: [x.email, x.mobile].filter(Boolean).join(" · "), badge: "Network member", href: `/admin/users/network/${x.id}` }))),
    );
    jobs.push(
      query<{ id: number; name: string | null; franchise_name: string | null; email: string | null; mobile: string | null }>(
        `SELECT id, name, franchise_name, email, mobile FROM f_distributor_list WHERE id = ? OR name LIKE ? OR franchise_name LIKE ? OR email LIKE ? OR REPLACE(REPLACE(mobile,' ',''),'-','') LIKE ? ORDER BY id DESC LIMIT 3`,
        [numeric, like, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "franchise", id: x.id, title: x.franchise_name || x.name || `Franchise #${x.id}`, sub: [x.name, x.email, x.mobile].filter(Boolean).join(" · "), badge: "Franchise", href: `/admin/users/franchise/${x.id}` }))),
    );
  }
  if (hasPerm(a, "staff", "view"))
    jobs.push(
      query<{ id: number; name: string; email: string; mobile: string | null }>(
        `SELECT u.id, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, s.mobile FROM users u LEFT JOIN sky_staff_profiles s ON s.user_id = u.id
         WHERE ${staffRowSql("u")} AND (u.id = ? OR CONCAT(u.firstname,' ',u.lastname) LIKE ? OR u.email LIKE ? OR REPLACE(s.mobile,' ','') LIKE ?) ORDER BY u.id LIMIT 3`,
        [numeric, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "person" as const, role: "admin", id: x.id, title: x.name, sub: [x.email, x.mobile].filter(Boolean).join(" · "), badge: "Staff", href: `/admin/staff/${x.id}` }))),
    );
  if (hasPerm(a, "orders", "view"))
    jobs.push(
      query<{ id: number; code: string; customer_name: string | null; total_amount: number }>(
        "SELECT id, code, customer_name, total_amount FROM order_list WHERE id = ? OR code LIKE ? OR customer_name LIKE ? OR customer_mobile LIKE ? ORDER BY id DESC LIMIT 4",
        [numeric, like, like, mobLike],
      ).then((r) => r.map((x) => ({ kind: "order" as const, id: x.id, title: `Order ${x.code}`, sub: `${x.customer_name ?? "Guest"} · ₹${Math.round(x.total_amount).toLocaleString("en-IN")}`, badge: "Order", href: `/admin/orders/${x.id}` }))),
    );
  const settled = await Promise.allSettled(jobs);
  return settled.flatMap((s) => (s.status === "fulfilled" ? s.value : []));
}
