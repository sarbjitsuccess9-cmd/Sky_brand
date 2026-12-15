import "server-only";
import { query } from "@/lib/db";
import { activeStaffSql } from "@/features/admin/staff/legacy";

/**
 * The staff org graph, loaded in one go (a company has tens, not millions, of staff).
 * Rank: 0 = Owner flag, otherwise the position's rank_level (1 most senior … 7 trainee), 99 = no position yet.
 * A person's superior = their explicit `reports_to`, else the nearest more senior position in the same office, else the first Owner.
 */
export type OrgNode = {
  uid: number; name: string; email: string; status: string; isOwner: boolean;
  positionId: number | null; positionKey: string | null; positionName: string | null; rank: number;
  typeId: number | null; typeName: string | null; officeId: number | null; reportsTo: number | null;
  canApprove: boolean; canTakeOver: boolean; active: boolean;
};
export type OrgGraph = { nodes: Map<number, OrgNode>; superior: (uid: number) => number | null; chainUp: (uid: number) => number[]; reports: (uid: number, deep?: boolean) => number[]; isAbove: (a: number, b: number) => boolean };

export async function loadOrg(): Promise<OrgGraph> {
  const rows = await query<{ uid: number; name: string; email: string; status: string; is_owner: number; pid: number | null; pkey: string | null; pname: string | null; rank: number | null; tid: number | null; tname: string | null; oid: number | null; boss: number | null; appr: number | null; take: number | null; act: number }>(
    `SELECT u.id AS uid, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, COALESCE(p.status,'active') AS status, COALESCE(p.is_owner,0) AS is_owner,
            o.position_id AS pid, ps.pos_key AS pkey, ps.name AS pname, ps.rank_level AS \`rank\`, o.type_id AS tid, st.name AS tname, o.office_id AS oid, o.reports_to AS boss,
            ps.can_approve AS appr, ps.can_take_over AS take, ${activeStaffSql("u")} AS act
     FROM users u LEFT JOIN sky_staff_profiles p ON p.user_id = u.id LEFT JOIN sky_staff_org o ON o.user_id = u.id
     LEFT JOIN sky_positions ps ON ps.id = o.position_id LEFT JOIN sky_staff_types st ON st.id = o.type_id
     ORDER BY u.id`,
  ).catch(() => []);
  const nodes = new Map<number, OrgNode>();
  for (const r of rows) {
    const isOwner = r.is_owner === 1;
    nodes.set(r.uid, {
      uid: r.uid, name: r.name || r.email, email: r.email, status: r.status, isOwner, positionId: r.pid, positionKey: r.pkey, positionName: isOwner && !r.pname ? "Owner" : r.pname,
      rank: isOwner ? 0 : (r.rank ?? 99), typeId: r.tid, typeName: r.tname, officeId: r.oid, reportsTo: r.boss, canApprove: isOwner || r.appr === 1, canTakeOver: isOwner || r.take === 1,
      active: r.status === "active" && r.act === 1,
    });
  }
  const live = [...nodes.values()].filter((n) => n.active);
  const owners = live.filter((n) => n.isOwner);
  const memo = new Map<number, number | null>();
  const superior = (uid: number): number | null => {
    if (memo.has(uid)) return memo.get(uid)!;
    const n = nodes.get(uid);
    let out: number | null = null;
    if (n) {
      if (n.reportsTo && nodes.get(n.reportsTo)?.active && n.reportsTo !== uid) out = n.reportsTo;
      else if (n.rank > 0) {
        const higher = n.rank >= 99 ? [] : live.filter((x) => x.uid !== uid && x.rank < n.rank && x.rank > 0 && (!n.officeId || x.officeId === n.officeId));
        const best = higher.sort((a, b) => b.rank - a.rank)[0];
        out = best?.uid ?? owners.find((o) => o.uid !== uid)?.uid ?? null;
      }
    }
    memo.set(uid, out);
    return out;
  };
  const chainUp = (uid: number) => {
    const out: number[] = [];
    let cur = superior(uid);
    while (cur && !out.includes(cur) && out.length < 12) { out.push(cur); cur = superior(cur); }
    return out;
  };
  const direct = (uid: number) => [...nodes.values()].filter((n) => n.uid !== uid && superior(n.uid) === uid).map((n) => n.uid);
  const reports = (uid: number, deep = false) => {
    if (!deep) return direct(uid);
    const seen = new Set<number>();
    const q = [uid];
    while (q.length) for (const c of direct(q.shift()!)) if (!seen.has(c)) { seen.add(c); q.push(c); }
    return [...seen];
  };
  const isAbove = (a: number, b: number) => {
    const x = nodes.get(a);
    const y = nodes.get(b);
    if (!x || !y || a === b) return false;
    return x.rank < y.rank || chainUp(b).includes(a);
  };
  return { nodes, superior, chainUp, reports, isAbove };
}

export type PositionRow = { id: number; pos_key: string; name: string; rank_level: number; parent_id: number | null; description: string | null; default_role_id: number | null; requires_2fa: number; can_approve: number; can_take_over: number; can_break_glass: number; desk_sections: string; is_system: number; is_active: number; sort_order: number; members: number };
export const listPositions = () =>
  query<PositionRow>(`SELECT p.*, (SELECT COUNT(*) FROM sky_staff_org o WHERE o.position_id = p.id) AS members FROM sky_positions p ORDER BY p.rank_level, p.sort_order, p.id`);

export type TypeRow = { id: number; type_key: string; name: string; description: string | null; default_role_id: number | null; contact_role_key: string | null; queues: string; skills: string | null; hours_note: string | null; commission_pct: number; is_system: number; is_active: number; members: number };
export const listTypes = () =>
  query<TypeRow>(`SELECT t.*, (SELECT COUNT(*) FROM sky_staff_org o WHERE o.type_id = t.id) AS members FROM sky_staff_types t ORDER BY t.is_system DESC, t.name`);
