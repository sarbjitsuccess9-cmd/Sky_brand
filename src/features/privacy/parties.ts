import "server-only";
import { one, query } from "@/lib/db";
import type { Role } from "@/lib/session";
import { getSession } from "@/lib/session";
import type { Viewer } from "./contact";

// Resolves (role, id) → display name / city / phone. Phones are returned ONLY to code that already passed contactAccess().

const NAME_SQL: Record<string, string> = {
  entrepreneur: "SELECT id, COALESCE(NULLIF(business_name,''), name) AS name, business_city AS city FROM eb_vendor_list WHERE id IN (?)",
  vendor: "SELECT id, shop_name AS name, NULL AS city FROM vendor_list WHERE id IN (?)",
  retailer: "SELECT id, COALESCE(NULLIF(company_name,''), name) AS name, company_city AS city FROM b_vendor_list WHERE id IN (?)",
  network: "SELECT id, name, city FROM m_vendor_list WHERE id IN (?)",
  franchise: "SELECT id, COALESCE(NULLIF(franchise_name,''), name) AS name, outlet_city AS city FROM f_distributor_list WHERE id IN (?)",
  pro: "SELECT id, COALESCE(NULLIF(business_name,''), name) AS name, city FROM sky_pros WHERE id IN (?)",
  customer: "SELECT id, TRIM(CONCAT(firstname, ' ', COALESCE(lastname,''))) AS name, NULL AS city FROM client_list WHERE id IN (?)",
  admin: "SELECT id, 'Sky Brand team' AS name, NULL AS city FROM users WHERE id IN (?)",
};

export type PartyInfo = { role: Role; id: number; name: string; city: string | null };
const key = (r: string, i: number) => `${r}:${i}`;

/** Display names for many parties at once. Customers show first name + initial only; staff show as "Sky Brand team". */
export async function partyInfo(parties: { role: string; id: number }[]): Promise<Map<string, PartyInfo>> {
  const out = new Map<string, PartyInfo>();
  const byRole = new Map<string, Set<number>>();
  for (const p of parties) (byRole.get(p.role) ?? byRole.set(p.role, new Set()).get(p.role)!).add(p.id);
  await Promise.all(
    [...byRole].map(async ([role, ids]) => {
      const sql = NAME_SQL[role];
      if (!sql || !ids.size) return;
      const rows = await query<{ id: number; name: string | null; city: string | null }>(sql, [[...ids]]).catch(() => []);
      for (const r of rows) {
        let name = (r.name ?? "").trim() || "Sky member";
        if (role === "customer") name = name.split(/\s+/).map((w, i) => (i === 0 ? w : `${w[0]}.`)).join(" ");
        if (role === "admin") name = "Sky Brand team";
        out.set(key(role, r.id), { role: role as Role, id: r.id, name, city: r.city });
      }
    }),
  );
  return out;
}
export const partyKey = key;

export async function nameOf(role: string, id: number): Promise<string> {
  return (await partyInfo([{ role, id }])).get(key(role, id))?.name ?? "Sky member";
}

/** The raw phone of an account. Call ONLY after contactAccess() allowed it (storefront public contact, urgent flow, staff). */
export async function phoneOf(role: string, id: number): Promise<string | null> {
  const sql: Record<string, string> = {
    entrepreneur: "SELECT mobile AS p FROM eb_vendor_list WHERE id = ?",
    vendor: "SELECT contact AS p FROM vendor_list WHERE id = ?",
    retailer: "SELECT mobile AS p FROM b_vendor_list WHERE id = ?",
    network: "SELECT mobile AS p FROM m_vendor_list WHERE id = ?",
    franchise: "SELECT mobile AS p FROM f_distributor_list WHERE id = ?",
    customer: "SELECT contact AS p FROM client_list WHERE id = ?",
  };
  if (!sql[role]) return null;
  const r = await one<{ p: string | null }>(sql[role]!, [id]);
  return r?.p?.trim() || null;
}

export async function currentViewer(): Promise<Viewer> {
  const s = await getSession();
  return s ? { role: s.role, id: s.uid } : { role: null, id: null };
}
