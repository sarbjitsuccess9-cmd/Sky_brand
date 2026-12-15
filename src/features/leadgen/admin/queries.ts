import "server-only";
import { one, query } from "@/lib/db";
import type { BatchRow, LeadRow } from "./core";

/** Admin reads for the lead-batch screens. Staff see everything here (this is Sky's own desk); members never reach these. */
export const memberNameSql = (roleCol: string, idCol: string) =>
  `CASE ${roleCol} WHEN 'entrepreneur' THEN (SELECT name FROM eb_vendor_list WHERE id = ${idCol}) WHEN 'vendor' THEN (SELECT COALESCE(NULLIF(shop_owner, ''), shop_name) FROM vendor_list WHERE id = ${idCol}) ELSE (SELECT name FROM b_vendor_list WHERE id = ${idCol}) END`;

const like = (q: string) => `%${q.replace(/[%_]/g, "")}%`;
const n = (v: unknown) => Number(v) || 0;

export type Overview = { batches: number; live: number; scheduled: number; leads: number; open: number; offers: number; claimed: number; converted: number; today: number; waiting: number };
export async function overview(): Promise<Overview> {
  const r = await one<Record<string, number>>(
    `SELECT (SELECT COUNT(*) FROM sky_lg_batches) AS batches,
            (SELECT COUNT(*) FROM sky_lg_batches WHERE status = 'live') AS live,
            (SELECT COUNT(*) FROM sky_lg_batches WHERE status = 'scheduled') AS scheduled,
            (SELECT COUNT(*) FROM sky_lg_leads) AS leads,
            (SELECT COUNT(*) FROM sky_lg_leads WHERE status = 'open') AS open,
            (SELECT COUNT(*) FROM sky_lg_offers) AS offers,
            (SELECT COUNT(*) FROM sky_lg_offers WHERE state = 'claimed') AS claimed,
            (SELECT COUNT(*) FROM sky_lg_offers WHERE converted_at IS NOT NULL) AS converted,
            (SELECT COUNT(*) FROM sky_lg_offers WHERE offered_at >= CURDATE()) AS today,
            (SELECT COUNT(*) FROM sky_lg_offers WHERE state = 'offered') AS waiting`,
  );
  return { batches: n(r?.batches), live: n(r?.live), scheduled: n(r?.scheduled), leads: n(r?.leads), open: n(r?.open), offers: n(r?.offers), claimed: n(r?.claimed), converted: n(r?.converted), today: n(r?.today), waiting: n(r?.waiting) };
}

export type BatchListRow = BatchRow & { lead_count: number; open_count: number; offer_count: number; claimed_count: number; converted_count: number; members: number };
export async function listBatches(f: { q?: string; status?: string }, page = 1, size = 15): Promise<{ rows: BatchListRow[]; total: number }> {
  const where: string[] = [];
  const p: unknown[] = [];
  if (f.q) (where.push("(b.title LIKE ? OR b.code LIKE ?)"), p.push(like(f.q), like(f.q)));
  if (f.status) (where.push("b.status = ?"), p.push(f.status));
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = n((await one<{ c: number }>(`SELECT COUNT(*) AS c FROM sky_lg_batches b ${w}`, p))?.c);
  const rows = await query<BatchListRow>(
    `SELECT b.*,
       (SELECT COUNT(*) FROM sky_lg_leads WHERE batch_id = b.id) AS lead_count,
       (SELECT COUNT(*) FROM sky_lg_leads WHERE batch_id = b.id AND status = 'open') AS open_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE batch_id = b.id) AS offer_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE batch_id = b.id AND state = 'claimed') AS claimed_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE batch_id = b.id AND converted_at IS NOT NULL) AS converted_count,
       COALESCE((SELECT member_count FROM sky_lg_audiences WHERE id = b.audience_id), 0) AS members
     FROM sky_lg_batches b ${w} ORDER BY b.id DESC LIMIT ? OFFSET ?`,
    [...p, size, (page - 1) * size],
  );
  return { rows, total };
}

export type BatchDetail = BatchListRow & { creator: string | null; audience_name: string | null };
export async function batchDetail(id: number): Promise<BatchDetail | null> {
  return one<BatchDetail>(
    `SELECT b.*,
       (SELECT COUNT(*) FROM sky_lg_leads WHERE batch_id = b.id) AS lead_count,
       (SELECT COUNT(*) FROM sky_lg_leads WHERE batch_id = b.id AND status = 'open') AS open_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE batch_id = b.id) AS offer_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE batch_id = b.id AND state = 'claimed') AS claimed_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE batch_id = b.id AND converted_at IS NOT NULL) AS converted_count,
       COALESCE((SELECT member_count FROM sky_lg_audiences WHERE id = b.audience_id), 0) AS members,
       (SELECT name FROM sky_lg_audiences WHERE id = b.audience_id) AS audience_name,
       (SELECT TRIM(CONCAT(firstname, ' ', lastname)) FROM users WHERE id = b.created_by) AS creator
     FROM sky_lg_batches b WHERE b.id = ?`,
    [id],
  );
}

export type BatchLead = LeadRow & { offer_count: number; waiting: number; claimers: string | null };
export async function batchLeads(batchId: number): Promise<BatchLead[]> {
  return query<BatchLead>(
    `SELECT l.*,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE lead_id = l.id) AS offer_count,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE lead_id = l.id AND state = 'offered') AS waiting,
       (SELECT GROUP_CONCAT(${memberNameSql("o.member_role", "o.member_id")} SEPARATOR ', ') FROM sky_lg_offers o WHERE o.lead_id = l.id AND o.state = 'claimed') AS claimers
     FROM sky_lg_leads l WHERE l.batch_id = ? ORDER BY l.id`,
    [batchId],
  );
}

export type OfferRow = { id: number; lead_id: number; lead_code: string; lead_name: string; member_role: string; member_id: number; member_name: string | null; kind: string; state: string; plan_key: string | null; offered_at: string; claimed_at: string | null; converted_at: string | null; decline_reason: string | null; intro_requested_at: string | null; member_status: string | null };
export async function batchOffers(batchId: number, f: { state?: string } = {}, page = 1, size = 25): Promise<{ rows: OfferRow[]; total: number }> {
  const w = f.state ? "AND o.state = ?" : "";
  const p: unknown[] = f.state ? [batchId, f.state] : [batchId];
  const total = n((await one<{ c: number }>(`SELECT COUNT(*) AS c FROM sky_lg_offers o WHERE o.batch_id = ? ${w}`, p))?.c);
  const rows = await query<OfferRow>(
    `SELECT o.id, o.lead_id, l.code AS lead_code, l.full_name AS lead_name, o.member_role, o.member_id, ${memberNameSql("o.member_role", "o.member_id")} AS member_name, o.kind, o.state, o.plan_key,
            o.offered_at, o.claimed_at, o.converted_at, o.decline_reason, o.intro_requested_at, g.status AS member_status
     FROM sky_lg_offers o JOIN sky_lg_leads l ON l.id = o.lead_id LEFT JOIN leadgen_leads g ON g.id = o.member_lead_id
     WHERE o.batch_id = ? ${w} ORDER BY o.id DESC LIMIT ? OFFSET ?`,
    [...p, size, (page - 1) * size],
  );
  return { rows, total };
}

export type LogRow = { id: number; batch_id: number | null; batch_title: string | null; lead_id: number | null; lead_code: string | null; member_role: string | null; member_id: number | null; member_name: string | null; event: string; detail: string | null; staff_name: string | null; created_at: string };
export type LogFilter = { batch?: number; event?: string; q?: string; from?: string; to?: string; member?: string };
function logWhere(f: LogFilter) {
  const where: string[] = [];
  const p: unknown[] = [];
  if (f.batch) (where.push("g.batch_id = ?"), p.push(f.batch));
  if (f.event) (where.push("g.event = ?"), p.push(f.event));
  if (f.from) (where.push("g.created_at >= ?"), p.push(`${f.from} 00:00:00`));
  if (f.to) (where.push("g.created_at <= ?"), p.push(`${f.to} 23:59:59`));
  if (f.member && /^(entrepreneur|vendor|retailer):\d+$/.test(f.member)) {
    const [r, i] = f.member.split(":");
    where.push("g.member_role = ? AND g.member_id = ?");
    p.push(r, Number(i));
  }
  if (f.q) (where.push(`(g.detail LIKE ? OR g.event LIKE ? OR b.title LIKE ? OR l.code LIKE ? OR ${memberNameSql("g.member_role", "g.member_id")} LIKE ?)`), p.push(like(f.q), like(f.q), like(f.q), like(f.q), like(f.q)));
  return { w: where.length ? `WHERE ${where.join(" AND ")}` : "", p };
}
const LOG_FROM = `FROM sky_lg_log g LEFT JOIN sky_lg_batches b ON b.id = g.batch_id LEFT JOIN sky_lg_leads l ON l.id = g.lead_id`;
export async function deliveryLog(f: LogFilter, page = 1, size = 30): Promise<{ rows: LogRow[]; total: number }> {
  const { w, p } = logWhere(f);
  const total = n((await one<{ c: number }>(`SELECT COUNT(*) AS c ${LOG_FROM} ${w}`, p))?.c);
  const rows = await query<LogRow>(
    `SELECT g.id, g.batch_id, b.title AS batch_title, g.lead_id, l.code AS lead_code, g.member_role, g.member_id, ${memberNameSql("g.member_role", "g.member_id")} AS member_name, g.event, g.detail,
            (SELECT TRIM(CONCAT(firstname, ' ', lastname)) FROM users WHERE id = g.staff_id) AS staff_name, g.created_at
     ${LOG_FROM} ${w} ORDER BY g.id DESC LIMIT ? OFFSET ?`,
    [...p, size, (page - 1) * size],
  );
  return { rows, total };
}
export async function exportLog(f: LogFilter, limit = 20000): Promise<LogRow[]> {
  const { w, p } = logWhere(f);
  return query<LogRow>(
    `SELECT g.id, g.batch_id, b.title AS batch_title, g.lead_id, l.code AS lead_code, g.member_role, g.member_id, ${memberNameSql("g.member_role", "g.member_id")} AS member_name, g.event, g.detail,
            (SELECT TRIM(CONCAT(firstname, ' ', lastname)) FROM users WHERE id = g.staff_id) AS staff_name, g.created_at
     ${LOG_FROM} ${w} ORDER BY g.id DESC LIMIT ?`,
    [...p, limit],
  );
}
export async function logEventKinds(): Promise<string[]> {
  return (await query<{ event: string }>("SELECT DISTINCT event FROM sky_lg_log ORDER BY event")).map((r) => r.event);
}

export type ExportLead = LeadRow & { batch_code: string; batch_title: string; offers: number; claimed_by: string | null; converted: number };
export async function exportLeads(batchId?: number): Promise<ExportLead[]> {
  return query<ExportLead>(
    `SELECT l.*, b.code AS batch_code, b.title AS batch_title,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE lead_id = l.id) AS offers,
       (SELECT GROUP_CONCAT(${memberNameSql("o.member_role", "o.member_id")} SEPARATOR '; ') FROM sky_lg_offers o WHERE o.lead_id = l.id AND o.state = 'claimed') AS claimed_by,
       (SELECT COUNT(*) FROM sky_lg_offers WHERE lead_id = l.id AND converted_at IS NOT NULL) AS converted
     FROM sky_lg_leads l JOIN sky_lg_batches b ON b.id = l.batch_id ${batchId ? "WHERE l.batch_id = ?" : ""} ORDER BY l.id DESC LIMIT 20000`,
    batchId ? [batchId] : [],
  );
}

/* ── Analytics ──────────────────────────────────────────────────────────────────────────────── */
export type Slice = { key: string; sent: number; claimed: number; converted: number; declined: number; expired: number };
const sliceSql = (expr: string, from: string) =>
  `SELECT ${expr} AS k, COUNT(*) AS sent, SUM(o.state = 'claimed') AS claimed, SUM(o.converted_at IS NOT NULL) AS converted, SUM(o.state = 'declined') AS declined, SUM(o.state = 'expired') AS expired
   ${from} WHERE o.offered_at >= ? GROUP BY k ORDER BY sent DESC LIMIT 40`;
const toSlice = (r: { k: string | null; sent: number; claimed: number; converted: number; declined: number; expired: number }): Slice => ({ key: r.k ?? "—", sent: n(r.sent), claimed: n(r.claimed), converted: n(r.converted), declined: n(r.declined), expired: n(r.expired) });

export async function analytics(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const from = "FROM sky_lg_offers o JOIN sky_lg_leads l ON l.id = o.lead_id";
  const [byCategory, byPlan, byRole, byDay, byBatch, top] = await Promise.all([
    query<{ k: string | null; sent: number; claimed: number; converted: number; declined: number; expired: number }>(sliceSql("COALESCE(NULLIF(l.category, ''), 'uncategorised')", from), [since]),
    query<{ k: string | null; sent: number; claimed: number; converted: number; declined: number; expired: number }>(sliceSql("COALESCE(o.plan_key, '—')", from), [since]),
    query<{ k: string | null; sent: number; claimed: number; converted: number; declined: number; expired: number }>(sliceSql("o.member_role", from), [since]),
    query<{ d: string; sent: number; claimed: number; converted: number }>(
      `SELECT DATE_FORMAT(o.offered_at, '%Y-%m-%d') AS d, COUNT(*) AS sent, SUM(o.state = 'claimed') AS claimed, SUM(o.converted_at IS NOT NULL) AS converted FROM sky_lg_offers o WHERE o.offered_at >= ? GROUP BY d ORDER BY d`,
      [since],
    ),
    query<{ k: string | null; sent: number; claimed: number; converted: number; declined: number; expired: number }>(sliceSql("b.title", "FROM sky_lg_offers o JOIN sky_lg_batches b ON b.id = o.batch_id"), [since]),
    query<{ member_role: string; member_id: number; name: string | null; sent: number; claimed: number; converted: number }>(
      `SELECT o.member_role, o.member_id, ${memberNameSql("o.member_role", "o.member_id")} AS name, COUNT(*) AS sent, SUM(o.state = 'claimed') AS claimed, SUM(o.converted_at IS NOT NULL) AS converted
       FROM sky_lg_offers o WHERE o.offered_at >= ? GROUP BY o.member_role, o.member_id ORDER BY converted DESC, claimed DESC, sent DESC LIMIT 10`,
      [since],
    ),
  ]);
  const avg = await one<{ mins: number | null }>("SELECT AVG(TIMESTAMPDIFF(MINUTE, offered_at, claimed_at)) AS mins FROM sky_lg_offers WHERE state = 'claimed' AND offered_at >= ?", [since]);
  return {
    days,
    byCategory: byCategory.map(toSlice), byPlan: byPlan.map(toSlice), byRole: byRole.map(toSlice), byBatch: byBatch.map(toSlice),
    byDay: byDay.map((r) => ({ d: r.d, sent: n(r.sent), claimed: n(r.claimed), converted: n(r.converted) })),
    top: top.map((r) => ({ role: r.member_role, id: r.member_id, name: r.name ?? `#${r.member_id}`, sent: n(r.sent), claimed: n(r.claimed), converted: n(r.converted) })),
    avgClaimMins: avg?.mins === null || avg?.mins === undefined ? null : Math.round(Number(avg.mins)),
  };
}

/* ── Caps & member settings ─────────────────────────────────────────────────────────────────── */
export type CapRow = { cap_key: string; label: string; per_day: number; sort_order: number };
export const listCaps = () => query<CapRow>("SELECT cap_key, label, per_day, sort_order FROM sky_lg_caps ORDER BY sort_order, cap_key");
export type MemberSettingRow = { member_role: string; member_id: number; paused: number; cap_override: number | null; note: string | null; name: string | null; updated_at: string };
export const listMemberSettings = () =>
  query<MemberSettingRow>(`SELECT s.member_role, s.member_id, s.paused, s.cap_override, s.note, ${memberNameSql("s.member_role", "s.member_id")} AS name, s.updated_at FROM sky_lg_member_settings s ORDER BY s.updated_at DESC LIMIT 200`);
