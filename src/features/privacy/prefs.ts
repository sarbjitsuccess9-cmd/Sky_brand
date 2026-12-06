import "server-only";
import { exec, one, query } from "@/lib/db";
import { getSession, type Role } from "@/lib/session";
import { isBusinessRole } from "./contact";

// Per-business privacy choices (sky_privacy_prefs). No row = the safe defaults below.
export type Visibility = "public" | "members_only" | "hidden";
export type Prefs = { directory_visibility: Visibility; public_contact: boolean; allow_downline_contact: boolean; urgent_calls: boolean };
export const DEFAULT_PREFS: Prefs = { directory_visibility: "hidden", public_contact: false, allow_downline_contact: false, urgent_calls: true };

type Row = { directory_visibility: Visibility; public_contact: number; allow_downline_contact: number; urgent_calls: number };
const toPrefs = (r: Row | null): Prefs => (r ? { directory_visibility: r.directory_visibility, public_contact: !!r.public_contact, allow_downline_contact: !!r.allow_downline_contact, urgent_calls: !!r.urgent_calls } : DEFAULT_PREFS);

export async function getPrefs(role: Role | string, id: number): Promise<Prefs> {
  return toPrefs(await one<Row>("SELECT directory_visibility, public_contact, allow_downline_contact, urgent_calls FROM sky_privacy_prefs WHERE user_role = ? AND user_id = ?", [role, id]));
}

export async function prefsForMany(parties: { role: string; id: number }[]): Promise<Map<string, Prefs>> {
  const out = new Map<string, Prefs>();
  if (!parties.length) return out;
  const rows = await query<Row & { user_role: string; user_id: number }>(
    `SELECT user_role, user_id, directory_visibility, public_contact, allow_downline_contact, urgent_calls FROM sky_privacy_prefs WHERE ${parties.map(() => "(user_role = ? AND user_id = ?)").join(" OR ")}`,
    parties.flatMap((p) => [p.role, p.id]),
  );
  for (const r of rows) out.set(`${r.user_role}:${r.user_id}`, toPrefs(r));
  return out;
}

export async function savePrefs(role: Role | string, id: number, p: Prefs) {
  await exec(
    `INSERT INTO sky_privacy_prefs (user_role, user_id, directory_visibility, public_contact, allow_downline_contact, urgent_calls) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE directory_visibility = VALUES(directory_visibility), public_contact = VALUES(public_contact), allow_downline_contact = VALUES(allow_downline_contact), urgent_calls = VALUES(urgent_calls)`,
    [role, id, p.directory_visibility, p.public_contact ? 1 : 0, p.allow_downline_contact ? 1 : 0, p.urgent_calls ? 1 : 0],
  );
}

// ── Directory visibility ────────────────────────────────────────────────────────────────────
// Who is looking decides which visibility levels they may see:
//   marketing (home feed) → public only · anon → public · business (another entrepreneur/seller…) → public · customer → public + members_only · staff → all
export type Audience = "marketing" | "anon" | "business" | "customer" | "staff";

export async function currentAudience(): Promise<Audience> {
  const s = await getSession();
  if (!s) return "anon";
  if (s.role === "admin") return "staff";
  if (s.role === "customer") return "customer";
  return isBusinessRole(s.role) ? "business" : "anon";
}

/** SQL boolean: is the entrepreneur whose id is `ownerIdExpr` (a column such as "e.id", never user input) listed for this audience? */
export function storeListedSql(aud: Audience, ownerIdExpr: string): string {
  const levels = aud === "staff" ? "'public','members_only','hidden'" : aud === "customer" ? "'public','members_only'" : "'public'";
  return `COALESCE((SELECT pp.directory_visibility FROM sky_privacy_prefs pp WHERE pp.user_role = 'entrepreneur' AND pp.user_id = ${ownerIdExpr} LIMIT 1), 'hidden') IN (${levels})`;
}
