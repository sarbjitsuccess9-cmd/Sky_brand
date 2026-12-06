import "server-only";
import { one, query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { planAtLeast, PLAN_LABEL, type PlanTier } from "@/features/home/planRank";
import { LIVE_SQL } from "./routing-core";
import { inWindow } from "./requests-core";

// The contact registry (sky_contact_options): what a given viewer may use to reach Sky Brand, and whether staff are there.
// Docs: docs/modules/support.md → "Contact registry".
export type Viewer = { role: string; id: number | null; name: string; email: string; plan: string | null }; // role "guest" when signed out
export type FieldDef = { key: string; label: string; type: "text" | "textarea" | "select" | "datetime"; options?: string[]; required?: boolean };
export type ContactKind = "chat" | "voice_call" | "video_call" | "callback" | "meeting" | "request_form" | "email";

type Row = {
  option_key: string; label: string; blurb: string | null; kind: ContactKind; topic: string; roles: string; audience: string; min_plan: string | null;
  hours_start: number | null; hours_end: number | null; days: string; sla_minutes: number; icon: string | null; contact_value: string | null; fields: string | null;
};
export type ContactOption = {
  key: string; label: string; blurb: string | null; kind: ContactKind; topic: string; role: string; icon: string | null; contactValue: string | null;
  fields: FieldDef[]; slaMinutes: number; openNow: boolean; hours: string | null; staffLive: number; locked: string | null;
};

export async function getViewer(): Promise<Viewer> {
  const s = await getSession();
  if (!s) return { role: "guest", id: null, name: "", email: "", plan: null };
  let plan: string | null = null;
  if (s.role === "entrepreneur") plan = (await one<{ p: string }>("SELECT COALESCE(sky_plan, subscription_plan) AS p FROM eb_vendor_list WHERE id = ?", [s.uid]))?.p ?? null;
  return { role: s.role, id: s.uid, name: s.name, email: s.email, plan };
}

/** Does this audience string allow the role? any = everyone incl. guests · member = anyone signed in · else a comma list of roles. */
export const audienceAllows = (audience: string, role: string) => {
  const a = audience.split(",").map((x) => x.trim());
  return a.includes("any") || (role !== "guest" && a.includes("member")) || a.includes(role);
};

/** Plan gating applies to entrepreneurs (the only role with a Business Engine plan). Returns a reason when locked. */
export const planLock = (minPlan: string | null, v: Pick<Viewer, "role" | "plan">): string | null =>
  minPlan && v.role === "entrepreneur" && !planAtLeast(v.plan, minPlan as PlanTier) ? `Available from ${PLAN_LABEL[minPlan as PlanTier] ?? minPlan}` : null;

const f12 = (x: number) => `${x % 12 || 12} ${x >= 12 && x < 24 ? "PM" : "AM"}`;
const parseFields = (raw: string | null): FieldDef[] => {
  try {
    const a = JSON.parse(raw ?? "[]") as FieldDef[];
    return Array.isArray(a) ? a.filter((f) => f && f.key && f.label && ["text", "textarea", "select", "datetime"].includes(f.type)) : [];
  } catch {
    return [];
  }
};

export async function getOptionRow(key: string): Promise<Row | null> {
  return one<Row>("SELECT * FROM sky_contact_options WHERE option_key = ? AND is_active = 1", [key.slice(0, 40)]);
}

/** Options this viewer can see, most relevant first (topic prefix match), with live-staff counts and locks. */
export async function listContactOptions(viewer: Viewer, opts: { topic?: string; kinds?: ContactKind[] } = {}): Promise<ContactOption[]> {
  const rows = await query<Row>("SELECT * FROM sky_contact_options WHERE is_active = 1 ORDER BY sort_order, option_key");
  const live = await query<{ role_key: string; n: number }>(
    `SELECT a.role_key, COUNT(DISTINCT a.staff_id) AS n FROM staff_role_assignments a JOIN staff_presence p ON p.staff_id = a.staff_id
     WHERE a.is_active = 1 AND ${LIVE_SQL} GROUP BY a.role_key`,
  );
  const liveBy = new Map(live.map((l) => [l.role_key, Number(l.n)]));
  const head = (opts.topic ?? "").split(":")[0]!.toLowerCase();
  return rows
    .filter((r) => audienceAllows(r.audience, viewer.role) && (!opts.kinds || opts.kinds.includes(r.kind)))
    .map((r): ContactOption => {
      const role = r.roles.split(",")[0]!.trim();
      return {
        key: r.option_key, label: r.label, blurb: r.blurb, kind: r.kind, topic: r.topic, role, icon: r.icon, contactValue: r.contact_value, fields: parseFields(r.fields),
        slaMinutes: r.sla_minutes, openNow: inWindow(r.hours_start, r.hours_end, r.days), staffLive: liveBy.get(role) ?? 0, locked: planLock(r.min_plan, viewer),
        hours: r.hours_start != null && r.hours_end != null ? `${f12(r.hours_start)} – ${f12(r.hours_end)}` : null,
      };
    })
    .sort((a, b) => Number(Boolean(head && b.topic.toLowerCase().startsWith(head))) - Number(Boolean(head && a.topic.toLowerCase().startsWith(head))));
}

export type MyRequest = { id: number; label: string; status: "requested" | "assigned" | "in_progress" | "done" | "cancelled"; created_at: string; due_at: string | null; staff_name: string | null; preferred_at: string | null; resolution: string | null };
export async function myRequests(viewer: Viewer, limit = 12): Promise<MyRequest[]> {
  if (!viewer.id) return [];
  return query<MyRequest>(
    `SELECT r.id, COALESCE(o.label, r.topic) AS label, r.status, r.created_at, r.due_at, r.preferred_at, r.resolution,
            (SELECT firstname FROM users u WHERE u.id = r.assigned_staff) AS staff_name
     FROM sky_requests r LEFT JOIN sky_contact_options o ON o.option_key = r.option_key
     WHERE r.requester_role = ? AND r.requester_id = ? ORDER BY r.status IN ('done','cancelled'), r.id DESC LIMIT ?`,
    [viewer.role, viewer.id, limit],
  );
}

/** Role that should answer a topic when no option matches (team → role, else support). */
export async function roleForTopic(topic: string, kind?: ContactKind): Promise<{ role: string; sla: number; optionKey: string | null }> {
  const opt = await one<{ option_key: string; roles: string; sla_minutes: number }>(
    "SELECT option_key, roles, sla_minutes FROM sky_contact_options WHERE is_active = 1 AND topic = ? " + (kind ? "AND kind = ? " : "") + "ORDER BY sort_order LIMIT 1",
    kind ? [topic, kind] : [topic],
  );
  if (opt) return { role: opt.roles.split(",")[0]!.trim(), sla: opt.sla_minutes, optionKey: opt.option_key };
  const head = topic.toLowerCase().split(/[:/]/)[0] ?? "";
  const teams = await query<{ topic_prefixes: string; role_key: string | null }>("SELECT topic_prefixes, role_key FROM sky_support_teams WHERE is_active = 1 AND role_key IS NOT NULL ORDER BY sort_order");
  const t = teams.find((x) => x.topic_prefixes.split(",").some((p) => p.trim() && (head === p.trim() || head.startsWith(p.trim()))));
  return { role: t?.role_key ?? "support", sla: 240, optionKey: null };
}
