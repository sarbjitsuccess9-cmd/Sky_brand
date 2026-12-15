import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { exec, one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { loadOrg } from "./hierarchy";
import { settingNum } from "./settings";
import { weeklyRulesFor } from "./gate";
import { istParts } from "./time";

/**
 * STAFF SCORING. One formula, editable in Admin → Scoring (sky_score_weights):
 *   each metric becomes 0–100 against its "good" level, the person's own score is the weighted average of the metrics that have data,
 *   a manager's standing blends their own score with the average of their reports' standings (setting team_weight, default 30 %),
 *   so a manager is answerable for the people below them. Standing under `at_risk_score`, a weak team, or an open warning = "at risk".
 */
export type Metric = { key: string; label: string; weight: number; target: number; enabled: boolean; description: string | null };
export type MetricResult = { value: number | null; score: number | null; n: number };

export const periodOf = (d = new Date()) => istParts(d).date.slice(0, 7);
const range = (period: string) => {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${period}-01`, to: `${next}-01`, y, m };
};
const clamp = (n: number) => Math.max(0, Math.min(100, n));
/** Lower is better: at or under target = 100, 4× target (or worse) = 0. */
export const scoreLow = (v: number, target: number) => (v <= target ? 100 : clamp(100 - ((v - target) / (target * 3)) * 100));
/** Higher is better: reaching the target = 100. */
export const scoreHigh = (v: number, target: number) => clamp((v / Math.max(target, 1)) * 100);

export const listMetrics = () =>
  query<{ metric_key: string; label: string; description: string | null; weight: number; target_value: number | null; enabled: number }>("SELECT * FROM sky_score_weights ORDER BY sort_order").then((r) =>
    r.map((x): Metric => ({ key: x.metric_key, label: x.label, description: x.description, weight: Number(x.weight), target: Number(x.target_value ?? 0), enabled: x.enabled === 1 })),
  );

type Raw = Record<string, { value: number | null; n: number }>;

async function rawMetrics(uid: number, period: string, firstSla: number): Promise<Raw> {
  const { from, to } = range(period);
  const out: Raw = {};
  const q1 = async <T,>(sql: string, p: unknown[]) => (await one<T>(sql, p).catch(() => null)) as T | null;

  const rt = await q1<{ avg: number | null; n: number }>("SELECT AVG(TIMESTAMPDIFF(SECOND, assigned_at, first_staff_reply_at))/60 AS avg, COUNT(*) AS n FROM sky_chat_threads WHERE assigned_admin = ? AND assigned_at >= ? AND assigned_at < ? AND first_staff_reply_at IS NOT NULL AND first_staff_reply_at >= assigned_at", [uid, from, to]);
  out.response_time = { value: rt?.avg != null ? Number(rt.avg) : null, n: Number(rt?.n ?? 0) };

  const ch = await q1<{ n: number; c: number }>("SELECT COUNT(*) AS n, SUM(status = 'closed') AS c FROM sky_chat_threads WHERE assigned_admin = ? AND created_at >= ? AND created_at < ?", [uid, from, to]);
  const rq = await q1<{ n: number; c: number }>("SELECT COUNT(*) AS n, SUM(status = 'done') AS c FROM sky_requests WHERE assigned_staff = ? AND created_at >= ? AND created_at < ?", [uid, from, to]);
  const ln = await q1<{ n: number; c: number }>("SELECT COUNT(*) AS n, SUM(status IN ('approved','rejected','disbursed','closed','not_eligible')) AS c FROM sky_loan_applications WHERE assigned_staff_id = ? AND created_at >= ? AND created_at < ?", [uid, from, to]);
  const handled = Number(ch?.n ?? 0) + Number(rq?.n ?? 0) + Number(ln?.n ?? 0);
  const done = Number(ch?.c ?? 0) + Number(rq?.c ?? 0) + Number(ln?.c ?? 0);
  out.resolution = { value: handled ? (done / handled) * 100 : null, n: handled };

  const cs = await q1<{ avg: number | null; n: number }>("SELECT AVG(rating) AS avg, COUNT(*) AS n FROM sky_agent_reviews WHERE staff_id = ? AND kind = 'customer' AND status = 'submitted' AND submitted_at >= ? AND submitted_at < ?", [uid, from, to]);
  out.csat = { value: cs?.avg != null ? Number(cs.avg) * 20 : null, n: Number(cs?.n ?? 0) };

  const closed = Number(ch?.c ?? 0);
  const ro = await q1<{ n: number }>("SELECT COUNT(DISTINCT e.thread_id) AS n FROM sky_chat_events e JOIN sky_chat_threads t ON t.id = e.thread_id WHERE e.kind = 'reopened' AND t.assigned_admin = ? AND e.created_at >= ? AND e.created_at < ?", [uid, from, to]);
  out.reopen = { value: closed ? (Number(ro?.n ?? 0) / closed) * 100 : null, n: closed };

  const rs = await q1<{ n: number; g: number }>("SELECT COUNT(*) AS n, SUM(closed_at <= due_at) AS g FROM sky_requests WHERE assigned_staff = ? AND status = 'done' AND due_at IS NOT NULL AND closed_at IS NOT NULL AND created_at >= ? AND created_at < ?", [uid, from, to]);
  const cr = await q1<{ n: number; g: number }>("SELECT COUNT(*) AS n, SUM(TIMESTAMPDIFF(MINUTE, assigned_at, first_staff_reply_at) <= ?) AS g FROM sky_chat_threads WHERE assigned_admin = ? AND assigned_at >= ? AND assigned_at < ? AND first_staff_reply_at IS NOT NULL", [firstSla, uid, from, to]);
  const slaN = Number(rs?.n ?? 0) + Number(cr?.n ?? 0);
  out.sla = { value: slaN ? ((Number(rs?.g ?? 0) + Number(cr?.g ?? 0)) / slaN) * 100 : null, n: slaN };

  const nt = await q1<{ n: number; g: number }>(
    `SELECT COUNT(*) AS n, SUM(CHAR_LENGTH(COALESCE(t.close_note,'')) >= 15 OR EXISTS (SELECT 1 FROM sky_case_notes c WHERE c.subject_type = 'chat_thread' AND c.subject_id = CAST(t.id AS CHAR) AND CHAR_LENGTH(c.body) >= 15)) AS g
     FROM sky_chat_threads t WHERE t.assigned_admin = ? AND t.status = 'closed' AND t.closed_at >= ? AND t.closed_at < ?`, [uid, from, to]);
  out.notes = { value: Number(nt?.n ?? 0) ? (Number(nt?.g ?? 0) / Number(nt?.n ?? 1)) * 100 : null, n: Number(nt?.n ?? 0) };

  // attendance: of the days they were expected (their weekly hours or roster, minus holidays and approved leave, up to today) how many had a sign-in
  let att: { value: number | null; n: number } = { value: null, n: 0 };
  const weekly = await weeklyRulesFor(uid).catch(() => null);
  const roster = await query<{ d: string }>("SELECT DISTINCT DATE_FORMAT(shift_date,'%Y-%m-%d') AS d FROM sky_staff_shifts WHERE user_id = ? AND shift_date >= ? AND shift_date < ?", [uid, from, to]).catch(() => []);
  if (weekly || roster.length) {
    const today = istParts().date;
    const logins = new Set((await query<{ d: string }>("SELECT DISTINCT DATE_FORMAT(created_at,'%Y-%m-%d') AS d FROM sky_staff_logins WHERE user_id = ? AND success = 1 AND created_at >= ? AND created_at < ?", [uid, from, to]).catch(() => [])).map((r) => r.d));
    // sessions last for days, so a day also counts as present when the person did anything that was audited
    const acts = (await query<{ d: string }>("SELECT DISTINCT DATE_FORMAT(created_at,'%Y-%m-%d') AS d FROM sky_audit_log WHERE staff_id = ? AND created_at >= ? AND created_at < ?", [uid, from, to]).catch(() => [])).map((r) => r.d);
    for (const d of acts) logins.add(d);
    const holidays = new Set((await query<{ d: string }>("SELECT DATE_FORMAT(holiday_date,'%Y-%m-%d') AS d FROM sky_holidays WHERE holiday_date >= ? AND holiday_date < ?", [from, to]).catch(() => [])).map((r) => r.d));
    const leave = await query<{ f: string; t: string }>("SELECT DATE_FORMAT(from_date,'%Y-%m-%d') AS f, DATE_FORMAT(to_date,'%Y-%m-%d') AS t FROM sky_staff_leave WHERE user_id = ? AND status = 'approved' AND to_date >= ? AND from_date < ?", [uid, from, to]).catch(() => []);
    const rosterDays = new Set(roster.map((r) => r.d));
    let expected = 0, present = 0;
    for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) < to; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      if (iso >= today) break;
      if (holidays.has(iso) || leave.some((l) => iso >= l.f && iso <= l.t)) continue;
      const works = rosterDays.size ? rosterDays.has(iso) : !!weekly?.some((w) => w.weekday === d.getUTCDay());
      if (!works) continue;
      expected++;
      if (logins.has(iso)) present++;
    }
    att = { value: expected ? (present / expected) * 100 : null, n: expected };
  }
  out.attendance = att;

  const qa = await q1<{ avg: number | null; n: number }>("SELECT AVG(rating) AS avg, COUNT(*) AS n FROM sky_agent_reviews WHERE staff_id = ? AND kind IN ('internal','qa') AND status = 'submitted' AND submitted_at >= ? AND submitted_at < ?", [uid, from, to]);
  out.qa = { value: qa?.avg != null ? Number(qa.avg) * 20 : null, n: Number(qa?.n ?? 0) };
  return out;
}

const LOWER_BETTER = new Set(["response_time", "reopen"]);
export function scoreOf(raw: Raw, metrics: Metric[]): { own: number | null; detail: Record<string, MetricResult> } {
  const detail: Record<string, MetricResult> = {};
  let sum = 0, wsum = 0;
  for (const m of metrics) {
    const r = raw[m.key];
    if (!r || r.value === null || r.n === 0) { detail[m.key] = { value: r?.value ?? null, score: null, n: r?.n ?? 0 }; continue; }
    const s = LOWER_BETTER.has(m.key) ? scoreLow(r.value, m.target || 1) : scoreHigh(r.value, m.target || 100);
    detail[m.key] = { value: r.value, score: s, n: r.n };
    if (m.enabled && m.weight > 0) { sum += s * m.weight; wsum += m.weight; }
  }
  return { own: wsum ? sum / wsum : null, detail };
}

export type Standing = { staffId: number; period: string; own: number | null; team: number | null; score: number | null; atRisk: boolean; metrics: Record<string, MetricResult> };

/** Recompute everyone's standing for the month and store it (also awards badges). */
export async function refreshScores(period = periodOf()): Promise<{ people: number }> {
  const [org, metrics, tw, risk, firstSla] = await Promise.all([loadOrg(), listMetrics(), settingNum("team_weight"), settingNum("at_risk_score"), settingNum("sla_chat_first_min")]);
  const staff = [...org.nodes.values()].filter((n) => n.active);
  const own = new Map<number, { own: number | null; detail: Record<string, MetricResult> }>();
  for (const n of staff) own.set(n.uid, scoreOf(await rawMetrics(n.uid, period, firstSla), metrics));
  const standing = new Map<number, Standing>();
  const warnOpen = new Set((await query<{ staff_id: number }>("SELECT DISTINCT staff_id FROM sky_staff_warnings WHERE status = 'open'").catch(() => [])).map((r) => r.staff_id));
  // deepest first so a manager sees their reports' standings
  const depth = (uid: number) => org.chainUp(uid).length;
  for (const n of [...staff].sort((a, b) => depth(b.uid) - depth(a.uid))) {
    const o = own.get(n.uid)!;
    const reps = org.reports(n.uid).map((r) => standing.get(r)?.score).filter((x): x is number => x != null);
    const team = reps.length ? reps.reduce((a, b) => a + b, 0) / reps.length : null;
    const score = o.own !== null && team !== null ? o.own * (1 - tw / 100) + team * (tw / 100) : (o.own ?? team);
    const atRisk = (score !== null && score < risk) || (team !== null && team < risk) || warnOpen.has(n.uid);
    standing.set(n.uid, { staffId: n.uid, period, own: o.own, team, score, atRisk, metrics: o.detail });
  }
  for (const s of standing.values()) {
    await exec(
      `INSERT INTO sky_agent_scores (staff_id, period, own_score, team_score, score, metrics, at_risk) VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE own_score = VALUES(own_score), team_score = VALUES(team_score), score = VALUES(score), metrics = VALUES(metrics), at_risk = VALUES(at_risk), computed_at = NOW()`,
      [s.staffId, period, s.own, s.team, s.score, JSON.stringify(s.metrics), s.atRisk ? 1 : 0],
    );
  }
  await awardBadges(period);
  return { people: standing.size };
}

async function awardBadges(period: string) {
  const badges = await query<{ badge_key: string; rule_type: string; rule_value: number }>("SELECT badge_key, rule_type, rule_value FROM sky_badges WHERE is_active = 1");
  const scores = await query<{ staff_id: number; score: number | null; metrics: string | null }>("SELECT staff_id, score, metrics FROM sky_agent_scores WHERE period = ? AND score IS NOT NULL ORDER BY score DESC", [period]);
  await exec("DELETE FROM sky_staff_badges WHERE period = ?", [period]);
  const floor = (await settingNum("at_risk_score")) || 60;
  const award = (uid: number, key: string) => exec("INSERT IGNORE INTO sky_staff_badges (staff_id, badge_key, period) VALUES (?,?,?)", [uid, key, period]);
  for (const b of badges) {
    if (b.rule_type === "min_score") for (const s of scores) if (Number(s.score) >= Number(b.rule_value)) await award(s.staff_id, b.badge_key);
    if (b.rule_type === "top_n") for (const s of scores.filter((x) => Number(x.score) >= floor).slice(0, Number(b.rule_value))) await award(s.staff_id, b.badge_key); // a top rank needs a passing score too
    if (b.rule_type === "min_csat" || b.rule_type === "min_reviews") {
      for (const s of scores) {
        const m = s.metrics ? (JSON.parse(s.metrics) as Record<string, MetricResult>).csat : null;
        if (!m) continue;
        if (b.rule_type === "min_csat" && m.value != null && m.value >= Number(b.rule_value) && m.n >= 5) await award(s.staff_id, b.badge_key);
        if (b.rule_type === "min_reviews" && m.n >= Number(b.rule_value)) await award(s.staff_id, b.badge_key);
      }
    }
  }
}

export type ScoreRow = { staff_id: number; period: string; own_score: number | null; team_score: number | null; score: number | null; metrics: string | null; at_risk: number; name: string; email: string; position: string | null; type_name: string | null; office: string | null; reports_to: number | null };
export const leaderboard = (period: string) =>
  query<ScoreRow>(
    `SELECT s.staff_id, s.period, s.own_score, s.team_score, s.score, s.metrics, s.at_risk, TRIM(CONCAT(u.firstname,' ',u.lastname)) AS name, u.email, ps.name AS position, st.name AS type_name, of.name AS office, o.reports_to
     FROM sky_agent_scores s JOIN users u ON u.id = s.staff_id LEFT JOIN sky_staff_org o ON o.user_id = s.staff_id LEFT JOIN sky_positions ps ON ps.id = o.position_id
     LEFT JOIN sky_staff_types st ON st.id = o.type_id LEFT JOIN sky_offices of ON of.id = o.office_id
     WHERE s.period = ? ORDER BY s.score IS NULL, s.score DESC, name`, [period],
  ).catch(() => []);

export async function scoreHistory(uid: number, months = 6) {
  return query<{ period: string; score: number | null; own_score: number | null; team_score: number | null }>("SELECT period, score, own_score, team_score FROM sky_agent_scores WHERE staff_id = ? ORDER BY period DESC LIMIT ?", [uid, months]).then((r) => r.reverse()).catch(() => []);
}

/* ── customer rating links ────────────────────────────────────────────────────────────────────────────────────────────────────── */
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/** One-time link asking the person served to rate the agent. Only a hash of the token is stored. */
export async function createRatingInvite(i: { staffId: number; subjectType: string; subjectId: string | number; memberRole?: string | null; memberId?: number | null }): Promise<string | null> {
  try {
    const exists = await one("SELECT id FROM sky_agent_reviews WHERE kind = 'customer' AND staff_id = ? AND subject_type = ? AND subject_id = ?", [i.staffId, i.subjectType, String(i.subjectId)]);
    if (exists) return null;
    const token = randomBytes(18).toString("base64url");
    await exec("INSERT INTO sky_agent_reviews (kind, staff_id, subject_type, subject_id, token_hash, member_role, member_id, status) VALUES ('customer',?,?,?,?,?,?, 'pending')", [i.staffId, i.subjectType, String(i.subjectId), sha(token), i.memberRole ?? null, i.memberId ?? null]);
    return `${env.appUrl}/rate/${token}`;
  } catch {
    return null;
  }
}
export async function findInvite(token: string) {
  return one<{ id: number; status: string; staff_id: number; subject_type: string | null; staff: string }>(
    "SELECT r.id, r.status, r.staff_id, r.subject_type, (SELECT TRIM(CONCAT(u.firstname,' ',LEFT(COALESCE(u.lastname,''),1))) FROM users u WHERE u.id = r.staff_id) AS staff FROM sky_agent_reviews r WHERE r.token_hash = ?", [sha(token)],
  ).catch(() => null);
}
export async function submitRating(token: string, rating: number, comment: string): Promise<boolean> {
  const inv = await findInvite(token);
  if (!inv || inv.status !== "pending" || rating < 1 || rating > 5) return false;
  await exec("UPDATE sky_agent_reviews SET rating = ?, comment = ?, status = 'submitted', submitted_at = NOW() WHERE id = ? AND status = 'pending'", [rating, comment.slice(0, 800) || null, inv.id]);
  return true;
}
