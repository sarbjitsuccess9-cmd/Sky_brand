import "server-only";
import { query } from "@/lib/db";

// Enforces a member's privacy choices wherever OTHER members see them (team lists, the tree, "newest in your network").
//   show_name off  -> shown by member ID only      show_city off -> city hidden
//   tree_visibility 'private' -> hidden from everyone but themselves; 'sponsor' -> only their direct sponsor sees name + city
// Rows for the viewer themself are never changed. Docs: docs/modules/mlm-member.md

type Shown = { id: number; code: string; name: string; city: string | null };

export async function maskMembers<T extends Shown>(viewerId: number, list: T[]): Promise<T[]> {
  const ids = [...new Set(list.map((m) => m.id).filter((id) => id !== viewerId))];
  if (!ids.length) return list;
  const rows = await query<{ id: number; sponsor: string | null; show_name: number | null; show_city: number | null; tree: string | null; prof: string | null }>(
    `SELECT m.id, m.sponsor_id AS sponsor, p.show_name, p.show_city, p.tree_visibility AS tree, p.profile_visibility AS prof
       FROM m_vendor_list m JOIN mlm_member_profiles p ON p.member_id = m.id WHERE m.id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  if (!rows.length) return list;
  const viewer = await query<{ user_id: string }>("SELECT user_id FROM m_vendor_list WHERE id = ?", [viewerId]);
  const viewerCode = viewer[0]?.user_id;
  const by = new Map(rows.map((r) => [r.id, r]));
  for (const m of list) {
    const r = by.get(m.id);
    if (!r || m.id === viewerId) continue;
    const hide = r.prof === "me" || r.tree === "private" || (r.tree === "sponsor" && r.sponsor !== viewerCode);
    if (hide || r.show_name === 0) m.name = m.code;
    if (hide || r.show_city === 0) m.city = null;
  }
  return list;
}
