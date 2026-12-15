import "server-only";
import { randomBytes } from "node:crypto";
import { exec, one, query, transaction } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { emitEvent } from "@/features/automation/emit";
import { notify } from "@/features/notifications/notify";
import { captureLeadSafe, logActivity } from "@/features/leads/core";
import { parseCsvObjects } from "@/features/keywords/csv";
import type { MemberRole } from "../config";
import { audienceKeys, audienceMembers, membersByKeys, resolveAudience, saveAudience } from "./audience";
import { ASSIGN_MODES, CSV_ALIASES, MEMBER_ROLES, memberKey, slugKey, type AssignMode, type AudienceFilter, type AudMember, type ContactPolicy } from "./types";

/**
 * ADMIN-GENERATED LEADS — engine. Staff create a batch of leads, pick an audience, and members see them in their lead generator
 * (/engine/leadgen?tab=sky, /seller/leadgen?tab=sky) to claim, accept or decline. Docs: docs/modules/leadgen-admin.md
 *   createBatch → addLeads → sendBatch (snapshots the audience, then distributeBatch) ; the scheduler job calls runBatchSweep().
 */

export const basePathOf = (role: string) => (role === "entrepreneur" ? "/engine/leadgen" : "/seller/leadgen");
const code = (p: string) => `${p}-${randomBytes(4).toString("hex").slice(0, 6).toUpperCase()}`;
const clip = (v: unknown, n: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, n) : null;
};
export const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

export async function logEvent(e: { batchId?: number | null; leadId?: number | null; member?: { role: string; id: number } | null; event: string; detail?: string | null; staffId?: number | null }) {
  await exec("INSERT INTO sky_lg_log (batch_id, lead_id, member_role, member_id, event, detail, staff_id) VALUES (?,?,?,?,?,?,?)", [e.batchId ?? null, e.leadId ?? null, e.member?.role ?? null, e.member?.id ?? null, e.event, clip(e.detail, 255), e.staffId ?? null]).catch(() => undefined);
}

/* ── Types ──────────────────────────────────────────────────────────────────────────────────── */
export type BatchRow = {
  id: number; code: string; title: string; source: string; status: "draft" | "scheduled" | "live" | "paused" | "done" | "cancelled"; assign_mode: AssignMode; max_claims: number;
  contact_policy: ContactPolicy; respect_caps: number; match_category: number; match_city: number; expiry_hours: number; accept_hours: number; track_crm: number;
  audience_mode: string; audience_id: number | null; filter_json: string | null; notes: string | null; send_at: string | null; sent_at: string | null; created_by: number | null; created_at: string;
};
export type LeadRow = {
  id: number; batch_id: number; code: string; full_name: string; phone: string | null; email: string | null; city: string | null; state: string | null; category: string | null; need_text: string | null;
  budget: string | null; brief: string | null; notes: string | null; assign_role: string | null; assign_id: number | null; status: "open" | "full" | "expired" | "withdrawn"; max_claims: number; claims_count: number;
  expires_at: string | null; crm_lead_id: number | null; created_at: string;
};
export type LeadInput = { name: string; phone?: string; email?: string; city?: string; state?: string; category?: string; need?: string; budget?: string; brief?: string; notes?: string; assignTo?: string };

export const getBatch = (id: number) => one<BatchRow>("SELECT * FROM sky_lg_batches WHERE id = ?", [id]);

/* ── Leads in, cleaned ──────────────────────────────────────────────────────────────────────── */
const phoneKey = (p: string | null | undefined) => {
  const d = String(p ?? "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d;
};

/** Reads a CSV / pasted table (header row required: name, phone or email, need or category…). */
export function parseLeadCsv(text: string): { leads: LeadInput[]; error?: string } {
  const { rows, missing } = parseCsvObjects(text, CSV_ALIASES);
  if (missing.length || !rows.length) return { leads: [], error: rows.length ? "The first row must name the columns, starting with \"name\"." : "Nothing to import yet — paste rows or choose a file." };
  return {
    leads: rows.map((r) => ({
      name: r.name ?? "", phone: r.phone, email: r.email, city: r.city, state: r.state, category: r.category, need: r.need, budget: r.budget, brief: r.brief, notes: r.notes, assignTo: r.assign_to,
    })),
  };
}

async function resolveMemberRef(ref: string | undefined): Promise<{ role: MemberRole; id: number } | null> {
  const r = (ref ?? "").trim();
  if (!r) return null;
  const direct = /^(entrepreneur|vendor|retailer):(\d+)$/.exec(r);
  if (direct) return (await membersByKeys([r]))[0] ? { role: direct[1] as MemberRole, id: Number(direct[2]) } : null;
  if (r.includes("@")) {
    for (const [role, sql] of [
      ["entrepreneur", "SELECT id FROM eb_vendor_list WHERE LOWER(email) = ? AND is_active = 1 LIMIT 1"],
      ["retailer", "SELECT id FROM b_vendor_list WHERE LOWER(email) = ? AND is_active = 1 LIMIT 1"],
      ["vendor", "SELECT id FROM vendor_list WHERE LOWER(email) = ? AND status = 1 AND delete_flag = 0 LIMIT 1"],
    ] as const) {
      const f = await one<{ id: number }>(sql, [r.toLowerCase()]);
      if (f) return { role, id: f.id };
    }
  }
  return null;
}

export type AddResult = { added: number; skipped: { row: number; why: string }[]; ids: number[] };

/** Adds leads to a batch. Rows that cannot be used are skipped with a reason; nothing else is lost. */
export async function addLeads(batchId: number, inputs: LeadInput[], staffId: number | null): Promise<AddResult> {
  const batch = await getBatch(batchId);
  if (!batch) return { added: 0, skipped: [{ row: 0, why: "Batch not found" }], ids: [] };
  const existing = await query<{ phone: string | null; email: string | null }>("SELECT phone, email FROM sky_lg_leads WHERE batch_id = ?", [batchId]);
  const seen = new Set<string>();
  for (const e of existing) {
    if (e.phone) seen.add(`p:${phoneKey(e.phone)}`);
    if (e.email) seen.add(`e:${e.email.toLowerCase()}`);
  }
  const live = batch.status === "live";
  const out: AddResult = { added: 0, skipped: [], ids: [] };
  let n = 0;
  for (const i of inputs) {
    n++;
    const name = clip(i.name, 120);
    const phone = clip(i.phone, 20);
    const email = clip(i.email, 160)?.toLowerCase() ?? null;
    if (!name || name.length < 2) { out.skipped.push({ row: n, why: "no name" }); continue; }
    if (phone && phoneKey(phone).length < 10) { out.skipped.push({ row: n, why: `phone "${phone}" is too short` }); continue; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { out.skipped.push({ row: n, why: `e-mail "${email}" looks wrong` }); continue; }
    if (!phone && !email) { out.skipped.push({ row: n, why: "needs a phone or an e-mail" }); continue; }
    const category = clip(i.category, 80);
    const need = clip(i.need, 500);
    if (!need && !category) { out.skipped.push({ row: n, why: "say what they need (or a category)" }); continue; }
    const keys = [phone ? `p:${phoneKey(phone)}` : null, email ? `e:${email}` : null].filter(Boolean) as string[];
    if (keys.some((k) => seen.has(k))) { out.skipped.push({ row: n, why: "already in this batch" }); continue; }
    keys.forEach((k) => seen.add(k));
    let assign: { role: MemberRole; id: number } | null = null;
    if (i.assignTo?.trim()) {
      assign = await resolveMemberRef(i.assignTo);
      if (!assign) { out.skipped.push({ row: n, why: `can't find member "${i.assignTo}"` }); continue; }
    }
    const r = await exec(
      `INSERT INTO sky_lg_leads (batch_id, code, full_name, phone, email, city, state, category, need_text, budget, brief, notes, assign_role, assign_id, max_claims, expires_at, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, ${live ? "NOW() + INTERVAL ? HOUR" : "NULL"}, ?)`,
      [batchId, code("LG"), name, phone, email, clip(i.city, 80), clip(i.state, 80), category, need, clip(i.budget, 60), clip(i.brief, 500), clip(i.notes, 500), assign?.role ?? null, assign?.id ?? null, batch.assign_mode === "claim" ? batch.max_claims : 1, ...(live ? [batch.expiry_hours] : []), staffId],
    );
    out.added++;
    out.ids.push(r.insertId);
  }
  if (out.added) {
    await logEvent({ batchId, event: "leads_added", detail: `${out.added} lead(s)${out.skipped.length ? `, ${out.skipped.length} skipped` : ""}`, staffId });
    if (live) await distributeBatch(batchId); // continue with the previous audience straight away
  }
  return out;
}

/* ── Batch ──────────────────────────────────────────────────────────────────────────────────── */
export type NewBatch = {
  title: string; source?: string; assignMode: AssignMode; maxClaims: number; contactPolicy: ContactPolicy; respectCaps: boolean; matchCategory: boolean; matchCity: boolean;
  expiryHours: number; acceptHours: number; trackCrm: boolean; audienceMode: "filter" | "last" | "saved" | "picked"; audienceId?: number | null; filter: AudienceFilter; notes?: string | null; sendAt?: string | null;
};
export async function createBatch(b: NewBatch, staffId: number | null): Promise<number> {
  const r = await exec(
    `INSERT INTO sky_lg_batches (code, title, source, assign_mode, max_claims, contact_policy, respect_caps, match_category, match_city, expiry_hours, accept_hours, track_crm, audience_mode, audience_id, filter_json, notes, send_at, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [code("LB"), b.title.slice(0, 160), b.source ?? "manual", b.assignMode, Math.max(1, Math.min(20, b.maxClaims)), b.contactPolicy, b.respectCaps ? 1 : 0, b.matchCategory ? 1 : 0, b.matchCity ? 1 : 0,
      Math.max(1, Math.min(24 * 90, b.expiryHours)), Math.max(1, Math.min(24 * 14, b.acceptHours)), b.trackCrm ? 1 : 0, b.audienceMode, b.audienceId ?? null, JSON.stringify(b.filter), clip(b.notes, 500), b.sendAt || null, staffId],
  );
  return r.insertId;
}

/** Which members will this batch's audience be? (Used by preview, sending and "send to the last set".) */
export async function resolveBatchMembers(b: { audience_mode: string; audience_id: number | null; filter_json: string | null }): Promise<AudMember[]> {
  const f = parseFilter(b.filter_json);
  if ((b.audience_mode === "last" || b.audience_mode === "saved") && b.audience_id) return audienceMembers(b.audience_id);
  if (b.audience_mode === "picked") return resolveAudience({ ...f, pickedOnly: true });
  return resolveAudience(f);
}
export function parseFilter(json: string | null | undefined): AudienceFilter {
  try {
    const f = JSON.parse(json ?? "{}") as Partial<AudienceFilter>;
    const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
    return {
      roles: arr(f.roles).filter((r) => MEMBER_ROLES.includes(r as MemberRole)) as MemberRole[], categories: arr(f.categories), types: arr(f.types), plans: arr(f.plans), states: arr(f.states),
      cities: arr(f.cities), picked: arr(f.picked), exclude: arr(f.exclude), pickedOnly: Boolean(f.pickedOnly),
    };
  } catch {
    return { roles: [], categories: [], types: [], plans: [], states: [], cities: [], picked: [], exclude: [], pickedOnly: false };
  }
}

/** Freezes the audience (and remembers it as "the last user set"), starts the clock on every lead and delivers. */
export async function sendBatch(batchId: number, staffId: number | null): Promise<{ ok: boolean; error?: string; members?: number; offered?: number }> {
  if (!(await flag("leadgen_admin_leads", true))) return { ok: false, error: "Sky-generated leads are switched off (Settings → feature switches: leadgen_admin_leads)." };
  const b = await getBatch(batchId);
  if (!b) return { ok: false, error: "Batch not found." };
  if (!["draft", "scheduled"].includes(b.status)) return { ok: false, error: `This batch is already ${b.status}.` };
  const leads = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_lg_leads WHERE batch_id = ? AND status = 'open'", [batchId]);
  if (!Number(leads?.n)) return { ok: false, error: "Add at least one lead first." };
  const members: AudMember[] = await resolveBatchMembers(b);
  if (!members.length) return { ok: false, error: "That audience has nobody in it yet. Widen the targeting or pick people by hand." };
  if (b.assign_mode === "fixed" && !b.filter_json?.includes('"picked":["') && !(await one("SELECT id FROM sky_lg_leads WHERE batch_id = ? AND assign_id IS NOT NULL LIMIT 1", [batchId]))) return { ok: false, error: "Fixed assignment needs a named member — hand-pick one, or add an assign_to column." };
  const audienceId = await saveAudience(members, { name: `${b.title} · ${members.length} member${members.length === 1 ? "" : "s"}`, filter: parseFilter(b.filter_json), batchId, staffId });
  if (b.audience_id && (b.audience_mode === "last" || b.audience_mode === "saved")) await exec("UPDATE sky_lg_audiences SET last_used_at = NOW() WHERE id = ?", [b.audience_id]);
  await exec("UPDATE sky_lg_leads SET expires_at = NOW() + INTERVAL ? HOUR WHERE batch_id = ? AND status = 'open' AND expires_at IS NULL", [b.expiry_hours, batchId]);
  await exec("UPDATE sky_lg_batches SET status = 'live', audience_id = ?, sent_at = COALESCE(sent_at, NOW()) WHERE id = ?", [audienceId, batchId]);
  await logEvent({ batchId, event: "sent", detail: `${members.length} member(s), mode ${b.assign_mode}`, staffId });
  const r = await distributeBatch(batchId);
  await emitEvent("leadgen.batch_sent", { batchId, title: b.title, members: members.length, offered: r.offered });
  return { ok: true, members: members.length, offered: r.offered };
}

/* ── Delivery ───────────────────────────────────────────────────────────────────────────────── */
export type Caps = { cap: number; used: number; paused: boolean };
/** Daily cap and today's usage for the given members (cap = per-member override, else the plan's cap). */
export async function capsFor(members: AudMember[]): Promise<Map<string, Caps>> {
  const planCaps = new Map((await query<{ cap_key: string; per_day: number }>("SELECT cap_key, per_day FROM sky_lg_caps")).map((r) => [r.cap_key, Number(r.per_day)]));
  const overrides = new Map((await query<{ member_role: string; member_id: number; paused: number; cap_override: number | null }>("SELECT member_role, member_id, paused, cap_override FROM sky_lg_member_settings")).map((r) => [`${r.member_role}:${r.member_id}`, r]));
  const used = new Map((await query<{ member_role: string; member_id: number; n: number }>("SELECT member_role, member_id, COUNT(*) AS n FROM sky_lg_offers WHERE offered_at >= CURDATE() GROUP BY member_role, member_id")).map((r) => [`${r.member_role}:${r.member_id}`, Number(r.n)]));
  const out = new Map<string, Caps>();
  for (const m of members) {
    const k = memberKey(m);
    const o = overrides.get(k);
    out.set(k, { cap: o?.cap_override ?? planCaps.get(m.plan) ?? 3, used: used.get(k) ?? 0, paused: Boolean(o?.paused) });
  }
  return out;
}

const sameCity = (lead: LeadRow, m: AudMember) => {
  const lc = (lead.city ?? "").trim().toLowerCase();
  const ls = (lead.state ?? "").trim().toLowerCase();
  if (!lc && !ls) return true;
  if (lc && m.city && lc === m.city.trim().toLowerCase()) return true;
  if (!lc && ls && m.state && ls === m.state.trim().toLowerCase()) return true;
  if (lc && ls && m.state && ls === m.state.trim().toLowerCase() && !m.city) return true;
  return false;
};
const sameCategory = (lead: LeadRow, m: AudMember) => !lead.category || (!!m.category && slugKey(lead.category) === slugKey(m.category));

/**
 * Offers every open lead of a live batch to the audience, respecting daily caps, paused members, matching and the assignment mode.
 * Idempotent: members who already have an offer for a lead are left alone, so it doubles as "continue" (top up as caps reset).
 */
export async function distributeBatch(batchId: number): Promise<{ offered: number; skippedCap: number; notified: number }> {
  const b = await getBatch(batchId);
  const none = { offered: 0, skippedCap: 0, notified: 0 };
  if (!b || b.status !== "live" || !b.audience_id) return none;
  if (!(await flag("leadgen_admin_leads", true))) return none;
  const members = await audienceMembers(b.audience_id);
  if (!members.length) return none;
  const leads = await query<LeadRow>("SELECT * FROM sky_lg_leads WHERE batch_id = ? AND status = 'open' AND (expires_at IS NULL OR expires_at > NOW()) ORDER BY id", [batchId]);
  if (!leads.length) return none;
  const offers = await query<{ lead_id: number; member_role: string; member_id: number; state: string }>("SELECT lead_id, member_role, member_id, state FROM sky_lg_offers WHERE batch_id = ?", [batchId]);
  const had = new Map<number, Set<string>>();
  const active = new Set<number>();
  for (const o of offers) {
    (had.get(o.lead_id) ?? had.set(o.lead_id, new Set()).get(o.lead_id)!).add(`${o.member_role}:${o.member_id}`);
    if (o.state === "offered" || o.state === "claimed") active.add(o.lead_id);
  }
  const caps = await capsFor(members);
  const lastOffer = new Map((await query<{ member_role: string; member_id: number; at: string }>("SELECT member_role, member_id, MAX(offered_at) AS at FROM sky_lg_offers GROUP BY member_role, member_id")).map((r) => [`${r.member_role}:${r.member_id}`, r.at]));
  const filter = parseFilter(b.filter_json);
  const firstPicked = filter.picked[0] ?? null;
  const gain = new Map<string, number>();
  const capped = new Set<string>();
  const rows: unknown[][] = [];
  const logs: { lead: LeadRow; m: AudMember; kind: string }[] = [];
  const acceptExp = `NOW() + INTERVAL ${Math.max(1, Math.floor(b.accept_hours))} HOUR`;

  const room = (m: AudMember) => {
    const c = caps.get(memberKey(m))!;
    if (c.paused) return false;
    if (!b.respect_caps) return true;
    return c.used < c.cap;
  };
  const take = (lead: LeadRow, m: AudMember, kind: "open" | "assigned") => {
    const k = memberKey(m);
    caps.get(k)!.used++;
    gain.set(k, (gain.get(k) ?? 0) + 1);
    (had.get(lead.id) ?? had.set(lead.id, new Set()).get(lead.id)!).add(k);
    active.add(lead.id);
    rows.push([lead.id, b.id, m.role, m.id, kind, m.plan, m.category, kind === "assigned" ? null : lead.expires_at]);
    logs.push({ lead, m, kind });
    lastOffer.set(k, new Date().toISOString());
  };

  for (const lead of leads) {
    const already = had.get(lead.id) ?? new Set<string>();
    let pool = members.filter((m) => !already.has(memberKey(m)));
    if (b.match_category && lead.category) pool = pool.filter((m) => sameCategory(lead, m));
    if (b.match_city && (lead.city || lead.state)) pool = pool.filter((m) => sameCity(lead, m));
    if (b.assign_mode === "claim") {
      for (const m of pool) {
        if (caps.get(memberKey(m))?.paused) continue;
        if (!room(m)) { capped.add(memberKey(m)); continue; }
        take(lead, m, "open");
      }
    } else if (b.assign_mode === "round_robin") {
      if (active.has(lead.id)) continue;
      const ok = pool.filter((m) => room(m));
      pool.filter((m) => !room(m) && !caps.get(memberKey(m))?.paused).forEach((m) => capped.add(memberKey(m)));
      if (!ok.length) continue;
      ok.sort((a, c) => caps.get(memberKey(a))!.used - caps.get(memberKey(c))!.used || String(lastOffer.get(memberKey(a)) ?? "").localeCompare(String(lastOffer.get(memberKey(c)) ?? "")));
      take(lead, ok[0]!, "assigned");
    } else {
      if (already.size || active.has(lead.id)) continue;
      const key = lead.assign_role && lead.assign_id ? `${lead.assign_role}:${lead.assign_id}` : firstPicked;
      const m = members.find((x) => memberKey(x) === key);
      if (!m) { await logEvent({ batchId, leadId: lead.id, event: "skipped", detail: "No member named for this lead (fixed mode)" }); continue; }
      if (caps.get(key!)?.paused) { await logEvent({ batchId, leadId: lead.id, member: m, event: "skipped_paused", detail: "Member has paused Sky leads" }); continue; }
      take(lead, m, "assigned");
    }
  }

  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    await exec(
      `INSERT IGNORE INTO sky_lg_offers (lead_id, batch_id, member_role, member_id, kind, plan_key, category, expires_at) VALUES ${chunk.map((r) => `(?,?,?,?,?,?,?,${r[4] === "assigned" ? acceptExp : "?"})`).join(",")}`,
      chunk.flatMap((r) => (r[4] === "assigned" ? r.slice(0, 7) : r)),
    );
  }
  for (const l of logs) await logEvent({ batchId, leadId: l.lead.id, member: l.m, event: "offered", detail: l.kind === "assigned" ? "assigned — waiting for accept" : "open to claim" });
  // One line per capped member per day, not one per lead.
  for (const k of capped) {
    const [role, id] = k.split(":");
    const c = caps.get(k)!;
    const seen = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_lg_log WHERE batch_id = ? AND member_role = ? AND member_id = ? AND event = 'skipped_cap' AND created_at >= CURDATE()", [batchId, role, Number(id)]);
    if (!Number(seen?.n)) await logEvent({ batchId, member: { role: role!, id: Number(id) }, event: "skipped_cap", detail: `Daily limit reached (${c.used}/${c.cap}) — more leads wait for tomorrow` });
  }
  let notified = 0;
  for (const [k, n] of gain) {
    const [role, id] = k.split(":");
    const day = new Date().toISOString().slice(0, 10);
    const assigned = b.assign_mode !== "claim";
    await notify({
      to: { role: role!, id: Number(id) }, topic: "leads", kind: "leadgen",
      title: n === 1 ? (assigned ? "A new lead was assigned to you" : "A new lead from Sky is waiting") : `${n} new leads from Sky`,
      body: assigned ? `Accept within ${b.accept_hours} hours or it moves to the next member.` : b.assign_mode === "claim" ? "First to claim gets it — open your lead generator." : "Open your lead generator to take a look.",
      link: `${basePathOf(role!)}?tab=sky`, dedupe: `lg:${b.id}:${k}:${day}`, importance: "high",
    });
    await logEvent({ batchId, member: { role: role!, id: Number(id) }, event: "notified", detail: `${n} lead(s)` });
    notified++;
  }
  if (rows.length) await emitEvent("leadgen.offers_sent", { batchId, offers: rows.length, members: gain.size });
  return { offered: rows.length, skippedCap: capped.size, notified };
}

/* ── Member actions ─────────────────────────────────────────────────────────────────────────── */
export type Viewer = { role: MemberRole; id: number; name: string };
export type ClaimResult = { ok: true; memberLeadId: number; masked: boolean } | { ok: false; error: string };

/** Claim (open lead) or accept (assigned lead). First come, first served — the lead row is locked while it is decided. */
export async function claimOffer(v: Viewer, offerId: number): Promise<ClaimResult> {
  if (!(await flag("leadgen_admin_leads", true))) return { ok: false, error: "Sky leads are paused for a moment. Please try again soon." };
  type Joined = { id: number; lead_id: number; batch_id: number; state: string; kind: string; offer_exp: string | null };
  let crmArgs: { lead: LeadRow; batch: BatchRow; leadId: number } | null = null;
  const res = await transaction<ClaimResult>(async (conn) => {
    const [[o]] = (await conn.query("SELECT id, lead_id, batch_id, state, kind, expires_at AS offer_exp FROM sky_lg_offers WHERE id = ? AND member_role = ? AND member_id = ? FOR UPDATE", [offerId, v.role, v.id])) as unknown as [Joined[]];
    if (!o) return { ok: false, error: "That lead isn't in your inbox." };
    if (o.state === "claimed") return { ok: false, error: "You already have this lead." };
    if (o.state !== "offered") return { ok: false, error: o.state === "withdrawn" ? "Someone else claimed this lead first." : "This lead is no longer available." };
    const [[lead]] = (await conn.query("SELECT * FROM sky_lg_leads WHERE id = ? FOR UPDATE", [o.lead_id])) as unknown as [LeadRow[]];
    const [[batch]] = (await conn.query("SELECT * FROM sky_lg_batches WHERE id = ?", [o.batch_id])) as unknown as [BatchRow[]];
    if (!lead || !batch) return { ok: false, error: "This lead is gone." };
    if (batch.status !== "live") return { ok: false, error: "This batch is paused. Please check back soon." };
    if (lead.status === "full") {
      await conn.query("UPDATE sky_lg_offers SET state = 'withdrawn', responded_at = NOW() WHERE id = ? AND state = 'offered'", [o.id]);
      return { ok: false, error: "Someone else claimed this lead first." };
    }
    if (lead.status !== "open" || (lead.expires_at && new Date(lead.expires_at.replace(" ", "T")) < new Date()) || (o.offer_exp && new Date(o.offer_exp.replace(" ", "T")) < new Date())) return { ok: false, error: "This lead has expired." };
    if (lead.claims_count >= lead.max_claims) return { ok: false, error: "Someone else claimed this lead first." };
    const masked = batch.contact_policy === "masked";
    const full = lead.full_name.trim();
    const shown = masked ? `${firstName(full)}${full.split(/\s+/).length > 1 ? ` ${full.split(/\s+/).pop()![0]}.` : ""}` : full;
    const interest = [lead.need_text, lead.category && !lead.need_text ? lead.category.replace(/_/g, " ") : null].filter(Boolean).join(" ").slice(0, 255);
    const [ins] = (await conn.query(
      "INSERT INTO leadgen_leads (user_role, user_id, platform, campaign, name, phone, email, city, interest, status, notes) VALUES (?,?,?,?,?,?,?,?,?,'new',?)",
      [v.role, v.id, "sky", batch.title.slice(0, 160), shown.slice(0, 120), masked ? null : lead.phone, masked ? null : lead.email, lead.city, interest || null, [lead.brief, masked ? "Contact is kept by Sky — tap \"Introduce us\" in Sky leads." : null].filter(Boolean).join(" · ") || null],
    )) as unknown as [{ insertId: number }];
    await conn.query("UPDATE sky_lg_offers SET state = 'claimed', claimed_at = NOW(), responded_at = NOW(), member_lead_id = ? WHERE id = ?", [ins.insertId, o.id]);
    const claims = lead.claims_count + 1;
    const full2 = claims >= lead.max_claims;
    await conn.query("UPDATE sky_lg_leads SET claims_count = ?, status = ? WHERE id = ?", [claims, full2 ? "full" : "open", lead.id]);
    if (full2) await conn.query("UPDATE sky_lg_offers SET state = 'withdrawn', responded_at = NOW() WHERE lead_id = ? AND id <> ? AND state = 'offered'", [lead.id, o.id]);
    crmArgs = { lead, batch, leadId: lead.id };
    return { ok: true, memberLeadId: ins.insertId, masked };
  });
  if (res.ok && crmArgs) {
    const { lead, batch } = crmArgs as { lead: LeadRow; batch: BatchRow };
    await logEvent({ batchId: batch.id, leadId: lead.id, member: v, event: "claimed", detail: batch.contact_policy === "masked" ? "contact kept masked" : "contact revealed to claimer" });
    await emitEvent("leadgen.lead_claimed", { batchId: batch.id, leadId: lead.id, userRole: v.role, userId: v.id }, { role: v.role, id: v.id });
    if (batch.track_crm) await mirrorToCrm(lead, batch, v);
    if (lead.claims_count + 1 >= lead.max_claims) await logEvent({ batchId: batch.id, leadId: lead.id, event: "full", detail: "all places taken — other offers withdrawn" });
  }
  return res;
}

/** The claimed lead is mirrored into the Sky CRM (source "leadgen_batch") so staff can see where it went. Never throws. */
async function mirrorToCrm(lead: LeadRow, batch: BatchRow, v: Viewer) {
  try {
    let crmId = lead.crm_lead_id;
    if (!crmId) {
      const c = await captureLeadSafe({ source: "leadgen_batch", sourceRef: `lglead:${lead.id}`, name: lead.full_name, email: lead.email, phone: lead.phone, city: lead.city, state: lead.state, interest: lead.category?.slice(0, 40) ?? null, message: lead.need_text, quiet: true, assign: false, tags: ["leadgen-batch"] });
      crmId = c?.id ?? null;
      if (crmId) {
        await exec("UPDATE sky_lg_leads SET crm_lead_id = ? WHERE id = ?", [crmId, lead.id]);
        await exec("UPDATE sky_leads SET first_response_at = COALESCE(first_response_at, NOW()) WHERE id = ?", [crmId]); // handed on — no response clock for staff
      }
    }
    if (crmId) await logActivity(crmId, "note", null, `Claimed by ${v.name} (${v.role} #${v.id}) from batch ${batch.code} — ${batch.title}`);
  } catch (e) {
    console.error("[leadgen-admin] crm mirror failed", e);
  }
}

export async function declineOffer(v: Viewer, offerId: number, reason?: string): Promise<{ ok: boolean; error?: string }> {
  const o = await one<{ id: number; lead_id: number; batch_id: number; state: string }>("SELECT id, lead_id, batch_id, state FROM sky_lg_offers WHERE id = ? AND member_role = ? AND member_id = ?", [offerId, v.role, v.id]);
  if (!o) return { ok: false, error: "That lead isn't in your inbox." };
  if (o.state !== "offered") return { ok: false, error: "This lead has already been dealt with." };
  await exec("UPDATE sky_lg_offers SET state = 'declined', responded_at = NOW(), decline_reason = ? WHERE id = ? AND state = 'offered'", [clip(reason, 160), o.id]);
  await logEvent({ batchId: o.batch_id, leadId: o.lead_id, member: v, event: "declined", detail: reason });
  const b = await getBatch(o.batch_id);
  if (b && b.assign_mode === "round_robin") await distributeBatch(o.batch_id); // the next member in turn
  return { ok: true };
}

export async function requestIntro(v: Viewer, offerId: number): Promise<{ ok: boolean; error?: string }> {
  const o = await one<{ id: number; lead_id: number; batch_id: number; state: string; intro_requested_at: string | null }>("SELECT id, lead_id, batch_id, state, intro_requested_at FROM sky_lg_offers WHERE id = ? AND member_role = ? AND member_id = ?", [offerId, v.role, v.id]);
  if (!o || o.state !== "claimed") return { ok: false, error: "Claim the lead first." };
  if (o.intro_requested_at) return { ok: true };
  await exec("UPDATE sky_lg_offers SET intro_requested_at = NOW() WHERE id = ?", [o.id]);
  await logEvent({ batchId: o.batch_id, leadId: o.lead_id, member: v, event: "intro_requested", detail: "member asked Sky to connect the call" });
  const { notifyStaff } = await import("@/features/notifications/notify");
  await notifyStaff({ topic: "leads", title: `Introduce ${v.name} to a lead`, body: "A member asked the Sky team to connect them with a claimed lead (contact is masked).", link: `/admin/leadgen?tab=log&q=intro`, dedupe: `lg-intro:${o.id}`, kind: "leadgen" });
  return { ok: true };
}

/** Called when a member moves a claimed lead through their pipeline (leadgen_leads.status). Records conversions. */
export async function noteStatusChange(v: Viewer, memberLeadId: number, status: string) {
  const o = await one<{ id: number; lead_id: number; batch_id: number; converted_at: string | null }>("SELECT id, lead_id, batch_id, converted_at FROM sky_lg_offers WHERE member_lead_id = ? AND member_role = ? AND member_id = ?", [memberLeadId, v.role, v.id]);
  if (!o) return;
  if (status === "won" && !o.converted_at) {
    await exec("UPDATE sky_lg_offers SET converted_at = NOW() WHERE id = ?", [o.id]);
    await logEvent({ batchId: o.batch_id, leadId: o.lead_id, member: v, event: "converted", detail: "member marked it won" });
    await emitEvent("leadgen.lead_converted", { batchId: o.batch_id, leadId: o.lead_id, userRole: v.role, userId: v.id }, { role: v.role, id: v.id });
    const lead = await one<{ crm_lead_id: number | null }>("SELECT crm_lead_id FROM sky_lg_leads WHERE id = ?", [o.lead_id]);
    if (lead?.crm_lead_id) await logActivity(lead.crm_lead_id, "note", null, `${v.name} marked this lead as won`).catch(() => undefined);
  } else if (status !== "won" && o.converted_at) {
    await exec("UPDATE sky_lg_offers SET converted_at = NULL WHERE id = ?", [o.id]);
  }
}

/* ── Staff controls ─────────────────────────────────────────────────────────────────────────── */
export async function setBatchStatus(batchId: number, status: "paused" | "live" | "cancelled", staffId: number | null): Promise<{ ok: boolean; error?: string }> {
  const b = await getBatch(batchId);
  if (!b) return { ok: false, error: "Batch not found." };
  if (status === "live" && b.status === "paused") await exec("UPDATE sky_lg_batches SET status = 'live' WHERE id = ?", [batchId]);
  else if (status === "paused" && b.status === "live") await exec("UPDATE sky_lg_batches SET status = 'paused' WHERE id = ?", [batchId]);
  else if (status === "cancelled" && !["done", "cancelled"].includes(b.status)) {
    await exec("UPDATE sky_lg_batches SET status = 'cancelled' WHERE id = ?", [batchId]);
    await exec("UPDATE sky_lg_leads SET status = 'withdrawn' WHERE batch_id = ? AND status = 'open'", [batchId]);
    await exec("UPDATE sky_lg_offers SET state = 'withdrawn', responded_at = NOW() WHERE batch_id = ? AND state = 'offered'", [batchId]);
  } else return { ok: false, error: `A ${b.status} batch can't be set to ${status}.` };
  await logEvent({ batchId, event: status === "live" ? "resumed" : status, staffId });
  if (status === "live") await distributeBatch(batchId);
  return { ok: true };
}

export async function withdrawLead(leadId: number, staffId: number | null): Promise<boolean> {
  const l = await one<LeadRow>("SELECT * FROM sky_lg_leads WHERE id = ?", [leadId]);
  if (!l || l.status !== "open") return false;
  await exec("UPDATE sky_lg_leads SET status = 'withdrawn' WHERE id = ?", [leadId]);
  await exec("UPDATE sky_lg_offers SET state = 'withdrawn', responded_at = NOW() WHERE lead_id = ? AND state = 'offered'", [leadId]);
  await logEvent({ batchId: l.batch_id, leadId, event: "withdrawn", detail: "taken back by staff", staffId });
  return true;
}

/** Point a live/paused/draft batch at a different audience (last set, a saved set, new filters) and deliver again. */
export async function retargetBatch(batchId: number, o: { mode: "filter" | "last" | "saved" | "picked"; audienceId?: number | null; filter?: AudienceFilter }, staffId: number | null): Promise<{ ok: boolean; error?: string; members?: number; offered?: number }> {
  const b = await getBatch(batchId);
  if (!b) return { ok: false, error: "Batch not found." };
  if (["done", "cancelled"].includes(b.status)) return { ok: false, error: `This batch is ${b.status}.` };
  const filter = o.filter ?? parseFilter(b.filter_json);
  const probe = { audience_mode: o.mode, audience_id: o.audienceId ?? null, filter_json: JSON.stringify(filter) };
  const members = await resolveBatchMembers(probe);
  if (!members.length) return { ok: false, error: "That audience has nobody in it." };
  const prev = o.mode === "last" || o.mode === "saved" ? o.audienceId : null;
  const audienceId = prev ?? (await saveAudience(members, { name: `${b.title} · re-sent to ${members.length}`, filter, batchId, staffId }));
  if (prev) await exec("UPDATE sky_lg_audiences SET last_used_at = NOW() WHERE id = ?", [prev]);
  await exec("UPDATE sky_lg_batches SET audience_mode = ?, audience_id = ?, filter_json = ? WHERE id = ?", [o.mode, audienceId, probe.filter_json, batchId]);
  await logEvent({ batchId, event: "resend", detail: `audience → ${o.mode} (${members.length} member(s))`, staffId });
  if (b.status === "draft" || b.status === "scheduled") return { ok: true, members: members.length, offered: 0 };
  if (b.status === "paused") await exec("UPDATE sky_lg_batches SET status = 'live' WHERE id = ?", [batchId]);
  const r = await distributeBatch(batchId);
  return { ok: true, members: members.length, offered: r.offered };
}

/** Nudge members who still have unclaimed offers from this batch. One message per member. */
export async function remindBatch(batchId: number, staffId: number | null): Promise<number> {
  const rows = await query<{ member_role: string; member_id: number; n: number }>(
    `SELECT o.member_role, o.member_id, COUNT(*) AS n FROM sky_lg_offers o JOIN sky_lg_leads l ON l.id = o.lead_id
     WHERE o.batch_id = ? AND o.state = 'offered' AND l.status = 'open' AND (l.expires_at IS NULL OR l.expires_at > NOW()) GROUP BY o.member_role, o.member_id`,
    [batchId],
  );
  const day = new Date().toISOString().slice(0, 10);
  for (const r of rows) {
    await notify({ to: { role: r.member_role, id: r.member_id }, topic: "leads", kind: "leadgen", title: Number(r.n) === 1 ? "A Sky lead is still waiting for you" : `${r.n} Sky leads are still waiting`, body: "Claim before someone else does, or let it go.", link: `${basePathOf(r.member_role)}?tab=sky`, dedupe: `lg-remind:${batchId}:${r.member_role}:${r.member_id}:${day}`, importance: "high" });
    await logEvent({ batchId, member: { role: r.member_role, id: r.member_id }, event: "reminded", detail: `${r.n} waiting`, staffId });
  }
  return rows.length;
}

/* ── Scheduler (job "leadgen.batches") ──────────────────────────────────────────────────────── */
export async function runBatchSweep(): Promise<string> {
  let sent = 0;
  let expired = 0;
  let moved = 0;
  let topped = 0;
  const due = await query<{ id: number }>("SELECT id FROM sky_lg_batches WHERE status = 'scheduled' AND send_at IS NOT NULL AND send_at <= NOW() ORDER BY send_at LIMIT 20");
  for (const d of due) {
    const r = await sendBatch(d.id, null);
    if (r.ok) sent++;
    else {
      await exec("UPDATE sky_lg_batches SET status = 'draft' WHERE id = ?", [d.id]);
      await logEvent({ batchId: d.id, event: "schedule_failed", detail: r.error });
    }
  }
  // Leads past their time.
  const old = await query<{ id: number; batch_id: number }>("SELECT id, batch_id FROM sky_lg_leads WHERE status = 'open' AND expires_at IS NOT NULL AND expires_at <= NOW() LIMIT 500");
  for (const l of old) {
    await exec("UPDATE sky_lg_leads SET status = 'expired' WHERE id = ?", [l.id]);
    const r = await exec("UPDATE sky_lg_offers SET state = 'expired', responded_at = NOW() WHERE lead_id = ? AND state = 'offered'", [l.id]);
    await logEvent({ batchId: l.batch_id, leadId: l.id, event: "expired", detail: `${r.affectedRows} offer(s) closed` });
    expired++;
  }
  // Assigned leads nobody accepted in time move on to the next member.
  const stale = await query<{ id: number; lead_id: number; batch_id: number; member_role: string; member_id: number }>(
    "SELECT o.id, o.lead_id, o.batch_id, o.member_role, o.member_id FROM sky_lg_offers o JOIN sky_lg_leads l ON l.id = o.lead_id WHERE o.kind = 'assigned' AND o.state = 'offered' AND o.expires_at IS NOT NULL AND o.expires_at <= NOW() AND l.status = 'open' LIMIT 300",
  );
  const redo = new Set<number>();
  for (const s of stale) {
    await exec("UPDATE sky_lg_offers SET state = 'expired', responded_at = NOW() WHERE id = ? AND state = 'offered'", [s.id]);
    await logEvent({ batchId: s.batch_id, leadId: s.lead_id, member: { role: s.member_role, id: s.member_id }, event: "expired", detail: "not accepted in time" });
    redo.add(s.batch_id);
    moved++;
  }
  // Top up live batches (caps reset every day, new leads may have been added, round-robin moves on).
  const live = await query<{ id: number }>("SELECT id FROM sky_lg_batches WHERE status = 'live'");
  for (const b of live) {
    const r = await distributeBatch(b.id);
    topped += r.offered;
    const open = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_lg_leads WHERE batch_id = ? AND status = 'open'", [b.id]);
    if (!Number(open?.n)) {
      await exec("UPDATE sky_lg_batches SET status = 'done' WHERE id = ?", [b.id]);
      await logEvent({ batchId: b.id, event: "done", detail: "every lead was claimed, expired or withdrawn" });
    }
  }
  return `${sent} scheduled batch(es) sent, ${expired} lead(s) expired, ${moved} unaccepted lead(s) moved on, ${topped} new offer(s) delivered`;
}

export { audienceKeys, ASSIGN_MODES };
