import "server-only";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { emitEvent } from "@/features/automation/emit";
import { notify, notifyStaff } from "@/features/notifications/notify";
import { activeStaffSql } from "@/features/admin/staff/legacy";

/**
 * LEADS CRM ENGINE — one place every lead enters through.
 *   import { captureLead } from "@/features/leads/core";
 *   await captureLead({ source: "plan_interest", name, email, phone, interest: "plan", message });
 * It de-duplicates (same e-mail / same last-10 phone digits in the last 180 days → `dup_of`), scores, sets the response-time (SLA)
 * clock, picks an owner (assignment rules, round-robin by fewest open leads), tells the owner and emits `lead.created`.
 * Never throws for the caller when used through `captureLeadSafe`. Docs: docs/modules/leads.md
 */

export type NewLead = {
  source: string;
  sourceRef?: string | null; // unique per origin row, e.g. "callback:7" — a second call with the same ref returns the first lead
  interest?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  city?: string | null;
  state?: string | null;
  message?: string | null;
  memberRole?: string | null;
  memberId?: number | null;
  value?: number | null;
  utm?: string | null;
  enquiryId?: number | null;
  tags?: string[];
  createdAt?: string | null; // back-dated syncs
  quiet?: boolean; // no notification / event (bulk imports)
  assign?: boolean; // default true
};
export type CaptureResult = { id: number; created: boolean; dupOf: number | null; owner: number | null };

const clip = (s: unknown, n: number) => {
  const v = String(s ?? "").trim();
  return v ? v.slice(0, n) : null;
};
export const digitsKey = (p: string | null | undefined) => {
  const d = String(p ?? "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d;
};

export async function openStageKeys(): Promise<string[]> {
  return (await query<{ stage_key: string }>("SELECT stage_key FROM sky_lead_stages WHERE kind = 'open' AND is_active = 1")).map((r) => r.stage_key);
}

/* ── Scoring ─────────────────────────────────────────────────────────────────────────────────── */
export type ScoreRule = { id: number; label: string; field: string; op: string; value: string; points: number };
type Scorable = { source_key: string; interest: string | null; email: string | null; phone: string | null; company: string | null; city: string | null; state: string | null; message: string | null; member_role: string | null; value_estimate: number | null };

const list = (v: string) => v.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
function ruleHits(r: ScoreRule, l: Scorable, tags: string[]): boolean {
  const lc = (v: string | null) => (v ?? "").trim().toLowerCase();
  const val = r.value.trim().toLowerCase();
  switch (r.field) {
    case "has_phone": return (digitsKey(l.phone).length >= 10) === (r.op !== "no");
    case "has_email": return Boolean(l.email) === (r.op !== "no");
    case "has_company": return Boolean(l.company) === (r.op !== "no");
    case "member": return Boolean(l.member_role) === (r.op !== "no");
    case "message_length": { const n = (l.message ?? "").trim().length; return r.op === "lte" ? n <= Number(val) : n >= Number(val); }
    case "value": { const n = Number(l.value_estimate ?? 0); return r.op === "lte" ? n <= Number(val) : n >= Number(val); }
    case "tag": return r.op === "in" ? list(val).some((t) => tags.includes(t)) : tags.includes(val);
    case "source": case "interest": case "city": case "state": {
      const have = lc(r.field === "source" ? l.source_key : (l as Record<string, unknown>)[r.field] as string | null);
      if (r.op === "in") return list(val).includes(have);
      if (r.op === "neq") return have !== val;
      return have === val;
    }
    default: return false;
  }
}
export function scoreOf(l: Scorable, tags: string[], rules: ScoreRule[]): { score: number; parts: { label: string; points: number }[] } {
  const parts = rules.filter((r) => ruleHits(r, l, tags)).map((r) => ({ label: r.label, points: r.points }));
  const raw = parts.reduce((a, p) => a + p.points, 0);
  return { score: Math.max(0, Math.min(100, raw)), parts };
}
export const scoringRules = () => query<ScoreRule>("SELECT id, label, field, op, value, points FROM sky_lead_scoring_rules WHERE is_active = 1 ORDER BY sort_order, id");

export async function rescoreLead(id: number): Promise<number | null> {
  if (!(await flag("lead_auto_score", true))) return null;
  const l = await one<Scorable & { score: number }>("SELECT source_key, interest, email, phone, company, city, state, message, member_role, value_estimate, score FROM sky_leads WHERE id = ?", [id]);
  if (!l) return null;
  const tags = (await query<{ tag: string }>("SELECT tag FROM sky_lead_tags WHERE lead_id = ?", [id])).map((t) => t.tag.toLowerCase());
  const { score } = scoreOf(l, tags, await scoringRules());
  if (score !== l.score) await exec("UPDATE sky_leads SET score = ? WHERE id = ?", [score, id]);
  return score;
}

/* ── Activity log ────────────────────────────────────────────────────────────────────────────── */
const CONTACT_KINDS = new Set(["call", "email", "whatsapp", "meeting"]);
export async function logActivity(leadId: number, kind: string, staffId: number | null, body: string) {
  await exec("INSERT INTO sky_lead_activities (lead_id, kind, staff_id, body) VALUES (?, ?, ?, ?)", [leadId, kind, staffId, body.slice(0, 1000)]);
  await exec(
    `UPDATE sky_leads SET last_activity_at = NOW()${staffId && CONTACT_KINDS.has(kind) ? ", first_response_at = COALESCE(first_response_at, NOW())" : ""} WHERE id = ?`,
    [leadId],
  );
}

/* ── Assignment ──────────────────────────────────────────────────────────────────────────────── */
type AssignRule = { id: number; label: string; match_source: string | null; match_interest: string | null; match_state: string | null; match_city: string | null; min_score: number | null; role_key: string | null; staff_id: number | null };
type Pool = { staff_id: number; cities: string | null; states: string | null; open_n: number; last_at: string | null };

export async function pickOwner(l: { source_key: string; interest: string | null; city: string | null; state: string | null; score: number }, exclude: number[] = []): Promise<{ staffId: number; rule: string } | null> {
  const rules = await query<AssignRule>("SELECT * FROM sky_lead_assign_rules WHERE is_active = 1 ORDER BY priority, id");
  const lc = (v: string | null) => (v ?? "").trim().toLowerCase();
  for (const r of rules) {
    if (r.match_source && !list(r.match_source).includes(lc(l.source_key))) continue;
    if (r.match_interest && !list(r.match_interest).includes(lc(l.interest))) continue;
    if (r.match_state && !list(r.match_state).includes(lc(l.state))) continue;
    if (r.match_city && !list(r.match_city).includes(lc(l.city))) continue;
    if (r.min_score != null && l.score < r.min_score) continue;
    if (r.staff_id) {
      const ok = await one(`SELECT id FROM users WHERE id = ? AND ${activeStaffSql("")}`, [r.staff_id]);
      if (ok && !exclude.includes(r.staff_id)) return { staffId: r.staff_id, rule: r.label };
      continue;
    }
    if (!r.role_key) continue;
    const pool = await query<Pool>(
      `SELECT a.staff_id, a.cities, a.states,
         (SELECT COUNT(*) FROM sky_leads x WHERE x.owner_staff_id = a.staff_id AND x.stage_key IN (SELECT stage_key FROM sky_lead_stages WHERE kind = 'open')) AS open_n,
         (SELECT MAX(x.assigned_at) FROM sky_leads x WHERE x.owner_staff_id = a.staff_id) AS last_at
       FROM staff_role_assignments a
       JOIN users u ON u.id = a.staff_id AND ${activeStaffSql("u")}
       LEFT JOIN sky_staff_profiles p ON p.user_id = u.id
       WHERE a.role_key = ? AND a.is_active = 1 AND (p.status IS NULL OR p.status = 'active')`,
      [r.role_key],
    );
    let cands = pool.filter((p) => !exclude.includes(p.staff_id));
    if (!cands.length) continue;
    // someone who serves the lead's city / state goes first (region routing), else the whole pool
    const city = lc(l.city);
    const state = lc(l.state);
    const local = cands.filter((p) => (city && list(p.cities ?? "").includes(city)) || (state && list(p.states ?? "").includes(state)));
    if (local.length) cands = local;
    cands.sort((a, b) => Number(a.open_n) - Number(b.open_n) || String(a.last_at ?? "").localeCompare(String(b.last_at ?? "")) || a.staff_id - b.staff_id);
    return { staffId: cands[0]!.staff_id, rule: r.label };
  }
  return null;
}

export async function staffName(id: number | null): Promise<string> {
  if (!id) return "nobody";
  const u = await one<{ n: string }>("SELECT TRIM(CONCAT(firstname, ' ', lastname)) AS n FROM users WHERE id = ?", [id]);
  return u?.n?.trim() || `Staff #${id}`;
}

/** Give a lead to a staff member (null = unassign). Tells the new owner. */
export async function assignLead(id: number, staffId: number | null, by: number | null, how = "by hand"): Promise<void> {
  const l = await one<{ name: string; owner_staff_id: number | null }>("SELECT name, owner_staff_id FROM sky_leads WHERE id = ?", [id]);
  if (!l || l.owner_staff_id === staffId) return;
  await exec("UPDATE sky_leads SET owner_staff_id = ?, assigned_at = ? WHERE id = ?", [staffId, staffId ? new Date() : null, id]);
  await logActivity(id, "assign", by, staffId ? `Assigned to ${await staffName(staffId)} (${how})` : `Unassigned (${how})`);
  if (staffId && staffId !== by) {
    await notify({ to: { role: "admin", id: staffId }, topic: "leads", title: `Lead for you: ${l.name}`, body: "A lead was assigned to you. The response clock is running.", link: `/admin/leads/${id}`, dedupe: `lead-assign:${id}`, kind: "lead" });
  }
  await emitEvent("lead.assigned", { leadId: id, name: l.name, assignedStaff: staffId, how }, by ? { role: "admin", id: by } : null);
}

export async function autoAssign(id: number): Promise<number | null> {
  if (!(await flag("lead_auto_assign", true))) return null;
  const l = await one<{ source_key: string; interest: string | null; city: string | null; state: string | null; score: number; owner_staff_id: number | null }>("SELECT source_key, interest, city, state, score, owner_staff_id FROM sky_leads WHERE id = ?", [id]);
  if (!l || l.owner_staff_id) return l?.owner_staff_id ?? null;
  const pick = await pickOwner(l);
  if (!pick) return null;
  await assignLead(id, pick.staffId, null, `rule: ${pick.rule}`);
  return pick.staffId;
}

/* ── Capture ─────────────────────────────────────────────────────────────────────────────────── */
export async function captureLead(i: NewLead): Promise<CaptureResult> {
  if (i.sourceRef) {
    const ex = await one<{ id: number; dup_of: number | null; owner_staff_id: number | null }>("SELECT id, dup_of, owner_staff_id FROM sky_leads WHERE source_ref = ?", [i.sourceRef]);
    if (ex) return { id: ex.id, created: false, dupOf: ex.dup_of, owner: ex.owner_staff_id };
  }
  const name = clip(i.name, 120) ?? "Unknown";
  const email = clip(i.email, 160)?.toLowerCase() ?? null;
  const phone = clip(i.phone, 30);
  const known = await one<{ key_: string }>("SELECT source_key AS key_ FROM sky_lead_sources WHERE source_key = ? AND is_active = 1", [i.source]);
  const source = known ? i.source : "other";
  const sla = await one<{ sla_minutes: number }>("SELECT sla_minutes FROM sky_lead_sources WHERE source_key = ?", [source]);

  // duplicate: same e-mail, or same last 10 phone digits, within 180 days — the OLDEST such lead is the original
  let dupOf: number | null = null;
  const pk = digitsKey(phone);
  if (email || pk.length >= 10) {
    const conds: string[] = [];
    const p: unknown[] = [];
    if (email) (conds.push("email = ?"), p.push(email));
    if (pk.length >= 10) (conds.push("RIGHT(REGEXP_REPLACE(phone, '[^0-9]', ''), 10) = ?"), p.push(pk));
    const d = await one<{ id: number }>(`SELECT id FROM sky_leads WHERE (${conds.join(" OR ")}) AND dup_of IS NULL AND created_at > NOW() - INTERVAL 180 DAY ORDER BY id LIMIT 1`, p);
    dupOf = d?.id ?? null;
  }

  const r = await exec(
    `INSERT INTO sky_leads (source_key, source_ref, interest, name, email, phone, company, city, state, message, member_role, member_id, value_estimate, utm, enquiry_id, dup_of, sla_due_at, created_at, last_activity_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(COALESCE(?, NOW()), INTERVAL ? MINUTE), COALESCE(?, NOW()), COALESCE(?, NOW()))`,
    [source, i.sourceRef ?? null, clip(i.interest, 40), name, email, phone, clip(i.company, 160), clip(i.city, 80), clip(i.state, 80), clip(i.message, 5000), clip(i.memberRole, 20), i.memberId ?? null, i.value ?? null, clip(i.utm, 255), i.enquiryId ?? null, dupOf, i.createdAt ?? null, sla?.sla_minutes ?? 240, i.createdAt ?? null, i.createdAt ?? null],
  );
  const id = r.insertId;
  for (const t of i.tags ?? []) {
    const tag = cleanTag(t);
    if (tag) await exec("INSERT IGNORE INTO sky_lead_tags (lead_id, tag) VALUES (?, ?)", [id, tag]);
  }
  await logActivity(id, "created", null, `Arrived from ${source.replace(/_/g, " ")}${dupOf ? ` — looks like lead #${dupOf}` : ""}`);
  if (dupOf) await exec("INSERT IGNORE INTO sky_lead_tags (lead_id, tag) VALUES (?, 'duplicate')", [id]);
  await rescoreLead(id);
  const owner = i.assign === false ? null : await autoAssign(id);
  if (!i.quiet) {
    await emitEvent("lead.created", { leadId: id, source, interest: i.interest ?? null, name, userRole: i.memberRole ?? undefined, userId: i.memberId ?? undefined, assignedStaff: owner, duplicate: Boolean(dupOf) });
    if (!owner) await notifyStaff({ topic: "leads", title: `New lead: ${name}`, body: `${source.replace(/_/g, " ")}${i.interest ? ` · ${i.interest}` : ""}. Nobody owns it yet.`, link: `/admin/leads/${id}`, dedupe: `lead-new:${id}`, kind: "lead" });
  }
  return { id, created: true, dupOf, owner };
}

/** For call sites inside user-facing actions: never lets a CRM problem break the visitor's form. */
export async function captureLeadSafe(i: NewLead): Promise<CaptureResult | null> {
  try {
    return await captureLead(i);
  } catch (e) {
    console.error("[leads] capture failed", e);
    return null;
  }
}

export const cleanTag = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9 _-]/g, "").replace(/\s+/g, "-").slice(0, 40);

/* ── Stage moves ─────────────────────────────────────────────────────────────────────────────── */
const LEGACY_STATUS: Record<string, string> = { new: "new", contacted: "contacted", qualified: "contacted", proposal: "contacted", won: "closed", lost: "closed" };

export async function moveLead(id: number, stageKey: string, by: number | null, opts: { reason?: string | null; wonValue?: number | null } = {}): Promise<{ ok: boolean; error?: string }> {
  const stage = await one<{ stage_key: string; label: string; kind: string }>("SELECT stage_key, label, kind FROM sky_lead_stages WHERE stage_key = ? AND is_active = 1", [stageKey]);
  if (!stage) return { ok: false, error: "That stage doesn't exist." };
  const l = await one<{ name: string; stage_key: string; source_ref: string | null; owner_staff_id: number | null; value_estimate: number | null }>("SELECT name, stage_key, source_ref, owner_staff_id, value_estimate FROM sky_leads WHERE id = ?", [id]);
  if (!l) return { ok: false, error: "Lead not found." };
  if (l.stage_key === stageKey) return { ok: true };
  const closing = stage.kind !== "open";
  await exec(
    `UPDATE sky_leads SET stage_key = ?, closed_at = ?, lost_reason = ?, won_value = ?,
       first_response_at = COALESCE(first_response_at, ?), next_followup_at = IF(?, NULL, next_followup_at)
     WHERE id = ?`,
    [stageKey, closing ? new Date() : null, stage.kind === "lost" ? (opts.reason ?? "").slice(0, 160) || null : null, stage.kind === "won" ? (opts.wonValue ?? l.value_estimate ?? null) : null, by && l.stage_key === "new" ? new Date() : null, closing ? 1 : 0, id],
  );
  await logActivity(id, "stage", by, `Moved to ${stage.label}${stage.kind === "lost" && opts.reason ? ` — ${opts.reason}` : ""}`);
  if (closing) await exec("UPDATE sky_lead_tasks SET done_at = NOW(), done_by = ? WHERE lead_id = ? AND done_at IS NULL", [by, id]);
  const m = /^partner_leads:(\d+)$/.exec(l.source_ref ?? "");
  if (m) await exec("UPDATE partner_leads SET status = ? WHERE id = ?", [LEGACY_STATUS[stageKey] ?? "contacted", Number(m[1])]).catch(() => undefined);
  await emitEvent("lead.stage_changed", { leadId: id, name: l.name, from: l.stage_key, to: stageKey, kind: stage.kind, assignedStaff: l.owner_staff_id }, by ? { role: "admin", id: by } : null);
  return { ok: true };
}

/* ── Syncing the places leads already land (nothing is duplicated, nothing is lost) ─────────── */
type Src = { id: number; name: string | null; email: string | null; phone: string | null; company?: string | null; city?: string | null; message: string | null; interest?: string | null; source: string; created_at: string; role?: string | null; uid?: number | null };
const SYNCS: { ref: string; sql: string }[] = [
  {
    ref: "partner_leads",
    sql: `SELECT p.id, p.name, p.email, p.phone, p.company, NULL AS city, p.message, p.interest,
            CASE p.interest WHEN 'support' THEN 'contact_form' WHEN 'seller' THEN 'become_seller' ELSE 'partner_form' END AS source, p.created_at, NULL AS role, NULL AS uid
          FROM partner_leads p LEFT JOIN sky_leads l ON l.source_ref = CONCAT('partner_leads:', p.id) WHERE l.id IS NULL ORDER BY p.id LIMIT 300`,
  },
  {
    ref: "callback",
    sql: `SELECT c.id, c.name, NULL AS email, c.phone, NULL AS company, NULL AS city, CONCAT_WS(' · ', CONCAT('Topic: ', c.topic), c.context, c.note, IF(c.preferred_time IS NULL, NULL, CONCAT('Best time: ', c.preferred_time))) AS message,
            'support' AS interest, 'callback' AS source, c.created_at, c.member_role AS role, c.member_id AS uid
          FROM sky_callback_requests c LEFT JOIN sky_leads l ON l.source_ref = CONCAT('callback:', c.id) WHERE l.id IS NULL AND c.topic NOT LIKE 'payment:%' ORDER BY c.id LIMIT 300`,
  },
  {
    ref: "chat",
    sql: `SELECT t.id, t.name, t.email, t.phone, NULL AS company, NULL AS city, CONCAT_WS(' · ', CONCAT('Chat about ', t.topic), t.context) AS message,
            'support' AS interest, 'chat' AS source, t.created_at, NULL AS role, NULL AS uid
          FROM sky_chat_threads t LEFT JOIN sky_leads l ON l.source_ref = CONCAT('chat:', t.id)
          WHERE l.id IS NULL AND t.member_role IS NULL AND t.name <> '' AND (t.phone IS NOT NULL OR t.email IS NOT NULL) ORDER BY t.id LIMIT 300`,
  },
  {
    ref: "ad_enquiry",
    sql: `SELECT a.id, a.name, a.email, a.phone, a.business AS company, a.city, CONCAT_WS(' · ', IF(a.goal = '', NULL, CONCAT('Goal: ', a.goal)), IF(a.budget_band = '', NULL, CONCAT('Budget: ', a.budget_band)), a.message) AS message,
            'advertising' AS interest, 'ad_enquiry' AS source, a.created_at, NULL AS role, NULL AS uid
          FROM sky_ad_enquiries a LEFT JOIN sky_leads l ON l.source_ref = CONCAT('ad_enquiry:', a.id) WHERE l.id IS NULL ORDER BY a.id LIMIT 300`,
  },
  {
    ref: "webinar",
    sql: `SELECT r.id, r.name, r.email, r.phone, NULL AS company, NULL AS city, CONCAT('Registered for webinar #', r.webinar_id) AS message,
            'webinar' AS interest, 'webinar' AS source, r.created_at, r.user_role AS role, r.user_id AS uid
          FROM webinar_registrations r LEFT JOIN sky_leads l ON l.source_ref = CONCAT('webinar:', r.id) WHERE l.id IS NULL AND r.user_role IS NULL AND r.status <> 'cancelled' ORDER BY r.id LIMIT 300`,
  },
];

let lastSync = 0;
/** Pulls rows from partner_leads, call-backs, guest chats, ad enquiries and guest webinar sign-ups that are not in the CRM yet. */
export async function syncLegacyLeads(force = false): Promise<number> {
  if (!force && Date.now() - lastSync < 45_000) return 0;
  lastSync = Date.now();
  let n = 0;
  for (const s of SYNCS) {
    let rows: Src[] = [];
    try {
      rows = await query<Src>(s.sql);
    } catch {
      continue; // source table missing on an older install — skip it
    }
    for (const r of rows) {
      try {
        const res = await captureLead({
          source: r.source, sourceRef: `${s.ref}:${r.id}`, interest: r.interest ?? null, name: r.name || "Visitor", email: r.email, phone: r.phone, company: r.company, city: r.city,
          message: r.message, memberRole: r.role ?? null, memberId: r.uid ?? null, createdAt: r.created_at, quiet: new Date(r.created_at).getTime() < Date.now() - 36 * 3600_000,
        });
        if (res.created) n++;
      } catch (e) {
        console.error("[leads] sync failed", s.ref, r.id, e);
      }
    }
  }
  return n;
}

/* ── Sweep (run by the scheduler job "leads.sweep") ─────────────────────────────────────────── */
export async function runLeadSweep(): Promise<string> {
  const synced = await syncLegacyLeads(true);
  let breached = 0;
  let reminded = 0;
  if (await flag("lead_sla_alerts", true)) {
    const late = await query<{ id: number; name: string; owner_staff_id: number | null }>(
      `SELECT id, name, owner_staff_id FROM sky_leads
       WHERE first_response_at IS NULL AND sla_breached_at IS NULL AND sla_due_at < NOW() AND stage_key IN (SELECT stage_key FROM sky_lead_stages WHERE kind = 'open') AND dup_of IS NULL LIMIT 100`,
    );
    for (const l of late) {
      await exec("UPDATE sky_leads SET sla_breached_at = NOW() WHERE id = ?", [l.id]);
      await logActivity(l.id, "system", null, "Response time passed — nobody has answered yet.");
      const body = "Nobody has answered this lead within its response time.";
      if (l.owner_staff_id) await notify({ to: { role: "admin", id: l.owner_staff_id }, topic: "leads", title: `Late: ${l.name}`, body, link: `/admin/leads/${l.id}`, dedupe: `lead-sla:${l.id}`, importance: "high", kind: "lead" });
      else await notifyStaff({ topic: "leads", title: `Late and unowned: ${l.name}`, body, link: `/admin/leads/${l.id}`, dedupe: `lead-sla:${l.id}`, importance: "high", kind: "lead" });
      await emitEvent("lead.sla_breached", { leadId: l.id, name: l.name, assignedStaff: l.owner_staff_id });
      breached++;
    }
  }
  const due = await query<{ id: number; lead_id: number; title: string; staff_id: number | null; owner_staff_id: number | null; name: string }>(
    `SELECT t.id, t.lead_id, t.title, t.staff_id, l.owner_staff_id, l.name FROM sky_lead_tasks t JOIN sky_leads l ON l.id = t.lead_id
     WHERE t.done_at IS NULL AND t.reminded_at IS NULL AND t.due_at <= NOW() LIMIT 100`,
  );
  for (const t of due) {
    await exec("UPDATE sky_lead_tasks SET reminded_at = NOW() WHERE id = ?", [t.id]);
    const to = t.staff_id ?? t.owner_staff_id;
    if (to) await notify({ to: { role: "admin", id: to }, topic: "leads", title: `Follow up: ${t.title}`, body: `For ${t.name}.`, link: `/admin/leads/${t.lead_id}`, dedupe: `lead-task:${t.id}`, once: true, kind: "lead" });
    reminded++;
  }
  return `${synced} new lead(s) pulled in, ${breached} past response time, ${reminded} follow-up reminder(s)`;
}
