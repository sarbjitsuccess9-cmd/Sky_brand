import "server-only";
import { query } from "@/lib/db";

// Resolves where a notification can be delivered for a member of any panel. Used only by the platform itself (never shown across businesses).
export type Recipient = { role: string; id: number; name: string; email: string | null; mobile: string | null };

const SQL: Record<string, string> = {
  customer: "SELECT id, TRIM(CONCAT(firstname, ' ', COALESCE(lastname,''))) AS name, email, contact AS mobile FROM client_list WHERE id IN (?)",
  entrepreneur: "SELECT id, name, email, mobile FROM eb_vendor_list WHERE id IN (?)",
  vendor: "SELECT id, COALESCE(NULLIF(shop_owner,''), shop_name) AS name, email, contact AS mobile FROM vendor_list WHERE id IN (?)",
  retailer: "SELECT id, name, email, mobile FROM b_vendor_list WHERE id IN (?)",
  network: "SELECT id, name, email, mobile FROM m_vendor_list WHERE id IN (?)",
  franchise: "SELECT id, name, email, mobile FROM f_distributor_list WHERE id IN (?)",
  pro: "SELECT id, name, email, mobile FROM sky_pros WHERE id IN (?)",
  admin: "SELECT id, TRIM(CONCAT(firstname, ' ', COALESCE(lastname,''))) AS name, email, NULL AS mobile FROM users WHERE id IN (?)",
};

export async function recipientsFor(targets: { role: string; id: number }[]): Promise<Map<string, Recipient>> {
  const out = new Map<string, Recipient>();
  const byRole = new Map<string, Set<number>>();
  for (const t of targets) (byRole.get(t.role) ?? byRole.set(t.role, new Set()).get(t.role)!).add(t.id);
  await Promise.all(
    [...byRole].map(async ([role, ids]) => {
      const sql = SQL[role];
      if (!sql || !ids.size) return;
      const rows = await query<{ id: number; name: string | null; email: string | null; mobile: string | null }>(sql, [[...ids]]).catch(() => []);
      for (const r of rows) out.set(`${role}:${r.id}`, { role, id: r.id, name: (r.name ?? "").trim() || "there", email: r.email?.trim() || null, mobile: r.mobile?.trim() || null });
    }),
  );
  return out;
}
