import "server-only";
import { exec, one, query } from "@/lib/db";
import type { MemberRole } from "../config";
import { capKey, memberKey, MEMBER_ROLES, slugKey, type AudienceFilter, type AudMember } from "./types";

// Who can receive admin-generated leads: active entrepreneurs, B2B sellers and retail sellers. One definition per member table.
type Def = { from: string; name: string; business: string; plan: string; state: string | null; city: string | null; category: string; type: string; active: string; search: string };
const DEFS: Record<MemberRole, Def> = {
  entrepreneur: {
    from: "eb_vendor_list m",
    name: "m.name", business: "m.business_name", plan: "COALESCE(NULLIF(m.sky_plan, ''), m.subscription_plan)", state: "m.business_state", city: "m.business_city",
    category: "m.business_category", type: "m.business_type", active: "m.is_active = 1", search: "CONCAT_WS(' ', m.name, m.business_name, m.email, m.mobile, m.id)",
  },
  vendor: {
    from: "vendor_list m LEFT JOIN shop_type_list st ON st.id = m.shop_type_id",
    name: "COALESCE(NULLIF(m.shop_owner, ''), m.shop_name)", business: "m.shop_name", plan: "m.plans", state: null, city: null,
    category: "COALESCE(NULLIF(st.name, ''), m.b_type)", type: "m.b_type", active: "m.status = 1 AND m.delete_flag = 0", search: "CONCAT_WS(' ', m.shop_owner, m.shop_name, m.email, m.contact, m.id)",
  },
  retailer: {
    from: "b_vendor_list m",
    name: "m.name", business: "m.company_name", plan: "m.subscription_type", state: "m.company_state", city: "m.company_city",
    category: "m.business_category", type: "m.business_type", active: "m.is_active = 1", search: "CONCAT_WS(' ', m.name, m.company_name, m.email, m.mobile, m.id)",
  },
};

type Raw = { id: number; name: string | null; business: string | null; plan: string | null; state: string | null; city: string | null; category: string | null; type: string | null };
const toMember = (role: MemberRole, r: Raw): AudMember => ({
  role, id: r.id, name: r.name || `Member ${r.id}`, business: r.business || null, plan: capKey(role, r.plan), state: r.state || null, city: r.city || null, category: r.category || null, type: r.type || null,
});
const select = (role: MemberRole) => {
  const d = DEFS[role];
  return `SELECT m.id AS id, ${d.name} AS name, ${d.business} AS business, ${d.plan} AS plan, ${d.state ?? "NULL"} AS state, ${d.city ?? "NULL"} AS city, ${d.category} AS category, ${d.type} AS type FROM ${d.from}`;
};

/** Active members of the given kinds (capped so a huge table cannot stall an admin page). */
export async function loadMembers(roles: MemberRole[] = MEMBER_ROLES, ids?: Partial<Record<MemberRole, number[]>>): Promise<AudMember[]> {
  const out: AudMember[] = [];
  for (const role of roles) {
    const d = DEFS[role];
    const only = ids?.[role];
    if (only && !only.length) continue;
    const rows = await query<Raw>(`${select(role)} WHERE ${d.active}${only ? " AND m.id IN (?)" : ""} ORDER BY m.id LIMIT 30000`, only ? [only] : []);
    for (const r of rows) out.push(toMember(role, r));
  }
  return out;
}

const norm = (s: string | null | undefined) => String(s ?? "").trim().toLowerCase();
const has = (list: string[], v: string | null | undefined) => list.length === 0 || list.some((x) => slugKey(x) === slugKey(v));

/** Pure filter used for previews, sends and per-lead matching. */
export function filterMembers(all: AudMember[], f: AudienceFilter): AudMember[] {
  const picked = new Set(f.picked);
  const exclude = new Set(f.exclude);
  return all.filter((m) => {
    const k = memberKey(m);
    if (exclude.has(k)) return false;
    if (f.roles.length && !f.roles.includes(m.role)) return false;
    if (f.pickedOnly) return picked.has(k);
    if (picked.has(k)) return true; // hand-picked members are always included
    if (f.categories.length && !has(f.categories, m.category)) return false;
    if (f.types.length && !has(f.types, m.type)) return false;
    if (f.plans.length && !f.plans.includes(m.plan)) return false;
    if (f.states.length && !f.states.some((s) => norm(s) === norm(m.state))) return false;
    if (f.cities.length && !f.cities.some((c) => norm(c) === norm(m.city))) return false;
    return true;
  });
}

/** Members matching the filter right now. When nothing at all is chosen it is everyone ("send to all"). */
export async function resolveAudience(f: AudienceFilter): Promise<AudMember[]> {
  const roles = f.roles.length ? f.roles : MEMBER_ROLES;
  const all = await loadMembers(roles);
  return filterMembers(all, f);
}

export async function membersByKeys(keys: string[]): Promise<AudMember[]> {
  const ids: Partial<Record<MemberRole, number[]>> = {};
  for (const k of keys) {
    const [role, id] = k.split(":");
    if (MEMBER_ROLES.includes(role as MemberRole) && Number(id)) (ids[role as MemberRole] ??= []).push(Number(id));
  }
  const roles = (Object.keys(ids) as MemberRole[]).filter((r) => ids[r]?.length);
  return roles.length ? loadMembers(roles, ids) : [];
}

export type Facets = {
  categories: { key: string; label: string; n: number }[];
  types: { key: string; label: string; n: number }[];
  states: { key: string; n: number }[];
  cities: { key: string; n: number }[];
  plans: { key: string; n: number }[];
  roles: Record<string, number>;
  total: number;
};
/** What can be targeted, with how many members each choice reaches (for the composer's pickers). */
export async function audienceFacets(): Promise<Facets> {
  const all = await loadMembers();
  const tally = (get: (m: AudMember) => string | null) => {
    const map = new Map<string, { label: string; n: number }>();
    for (const m of all) {
      const v = get(m);
      if (!v) continue;
      const k = slugKey(v);
      const cur = map.get(k);
      if (cur) cur.n++;
      else map.set(k, { label: v, n: 1 });
    }
    return [...map.entries()].map(([key, v]) => ({ key, label: v.label, n: v.n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  };
  const cats = tally((m) => m.category);
  const types = tally((m) => m.type);
  const states = tally((m) => m.state).map((x) => ({ key: x.label, n: x.n }));
  const cities = tally((m) => m.city).map((x) => ({ key: x.label, n: x.n }));
  const plans = new Map<string, number>();
  const roles: Record<string, number> = {};
  for (const m of all) {
    plans.set(m.plan, (plans.get(m.plan) ?? 0) + 1);
    roles[m.role] = (roles[m.role] ?? 0) + 1;
  }
  return { categories: cats, types, states, cities, plans: [...plans.entries()].map(([key, n]) => ({ key, n })), roles, total: all.length };
}

/** Find members to hand-pick: by name, business, id, e-mail or mobile. */
export async function searchMembers(q: string, limit = 8): Promise<AudMember[]> {
  const term = q.trim();
  if (term.length < 2) return [];
  const out: AudMember[] = [];
  for (const role of MEMBER_ROLES) {
    const d = DEFS[role];
    const rows = await query<Raw>(`${select(role)} WHERE ${d.active} AND ${d.search} LIKE ? ORDER BY m.id LIMIT ?`, [`%${term.replace(/[%_]/g, "")}%`, limit]);
    for (const r of rows) out.push(toMember(role, r));
  }
  return out.slice(0, limit * 2);
}

/* ── Remembered audiences ("the last user set") ───────────────────────────────────────────────── */
export type AudienceRow = { id: number; name: string; kind: "send" | "saved"; member_count: number; source_batch_id: number | null; is_pinned: number; created_at: string; last_used_at: string | null; filter_json: string | null; batch_title: string | null };

/** Stores the exact set of members a send reached so it can be re-sent to later. */
export async function saveAudience(members: AudMember[], o: { name: string; kind?: "send" | "saved"; filter?: AudienceFilter | null; batchId?: number | null; staffId?: number | null }): Promise<number> {
  const r = await exec("INSERT INTO sky_lg_audiences (name, kind, filter_json, member_count, source_batch_id, created_by, last_used_at) VALUES (?, ?, ?, ?, ?, ?, NOW())", [o.name.slice(0, 140), o.kind ?? "send", o.filter ? JSON.stringify(o.filter) : null, members.length, o.batchId ?? null, o.staffId ?? null]);
  const id = r.insertId;
  for (let i = 0; i < members.length; i += 500) {
    const chunk = members.slice(i, i + 500);
    await exec(`INSERT IGNORE INTO sky_lg_audience_members (audience_id, member_role, member_id) VALUES ${chunk.map(() => "(?,?,?)").join(",")}`, chunk.flatMap((m) => [id, m.role, m.id]));
  }
  return id;
}

export async function audienceKeys(id: number): Promise<string[]> {
  const rows = await query<{ member_role: string; member_id: number }>("SELECT member_role, member_id FROM sky_lg_audience_members WHERE audience_id = ?", [id]);
  return rows.map((r) => `${r.member_role}:${r.member_id}`);
}

/** The members of a stored audience that are still active today. */
export async function audienceMembers(id: number): Promise<AudMember[]> {
  return membersByKeys(await audienceKeys(id));
}

const AUD_SELECT = `SELECT a.id, a.name, a.kind, a.member_count, a.source_batch_id, a.is_pinned, a.created_at, a.last_used_at, a.filter_json, b.title AS batch_title
  FROM sky_lg_audiences a LEFT JOIN sky_lg_batches b ON b.id = a.source_batch_id`;
export async function lastAudience(): Promise<AudienceRow | null> {
  return one<AudienceRow>(`${AUD_SELECT} WHERE a.kind = 'send' AND a.member_count > 0 ORDER BY a.id DESC LIMIT 1`);
}
export async function listAudiences(kind: "send" | "saved" | "all" = "all", limit = 60): Promise<AudienceRow[]> {
  return query<AudienceRow>(`${AUD_SELECT} ${kind === "all" ? "" : "WHERE a.kind = ?"} ORDER BY a.is_pinned DESC, a.id DESC LIMIT ?`, kind === "all" ? [limit] : [kind, limit]);
}
export async function getAudience(id: number): Promise<AudienceRow | null> {
  return one<AudienceRow>(`${AUD_SELECT} WHERE a.id = ?`, [id]);
}
