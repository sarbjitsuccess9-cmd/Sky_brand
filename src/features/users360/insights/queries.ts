import "server-only";
import { one, query } from "@/lib/db";

// Platform "trading" numbers for /admin/insights. Every figure comes straight from the live tables; nothing is cached or invented.
export type RangeKey = "7d" | "30d" | "90d" | "12m";
export const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "7d", label: "7 days", days: 7 }, { key: "30d", label: "30 days", days: 30 }, { key: "90d", label: "90 days", days: 90 }, { key: "12m", label: "12 months", days: 365 },
];
export type Bucket = "day" | "week" | "month";
export type Channel = "all" | "retail" | "b2b" | "mlm";
export const CHANNELS: { key: Channel; label: string }[] = [{ key: "all", label: "All orders" }, { key: "retail", label: "Retail" }, { key: "b2b", label: "B2B" }, { key: "mlm", label: "Network" }];
export const SIGNUP_TYPES = [
  { key: "customer", label: "Shoppers", table: "client_list", at: "date_created", where: "delete_flag = 0" },
  { key: "entrepreneur", label: "Entrepreneurs", table: "eb_vendor_list", at: "registration_date", where: "1 = 1" },
  { key: "vendor", label: "B2B sellers", table: "vendor_list", at: "date_created", where: "delete_flag = 0" },
  { key: "retailer", label: "Retail sellers", table: "b_vendor_list", at: "registration_date", where: "1 = 1" },
  { key: "network", label: "Network", table: "m_vendor_list", at: "registration_date", where: "1 = 1" },
  { key: "franchise", label: "Franchise", table: "f_distributor_list", at: "registration_date", where: "1 = 1" },
] as const;

export type Window = { from: string; to: string; days: number; bucket: Bucket; prevFrom: string; prevTo: string };
const ymd = (d: Date) => d.toISOString().slice(0, 10);
export function windowFor(key: RangeKey): Window {
  const days = RANGES.find((r) => r.key === key)?.days ?? 30;
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 864e5);
  const prevTo = new Date(from.getTime() - 864e5);
  const prevFrom = new Date(prevTo.getTime() - (days - 1) * 864e5);
  return { from: ymd(from), to: ymd(to), days, bucket: days <= 45 ? "day" : days <= 120 ? "week" : "month", prevFrom: ymd(prevFrom), prevTo: ymd(prevTo) };
}
const bucketSql = (col: string, b: Bucket) => (b === "day" ? `DATE(${col})` : b === "week" ? `DATE_SUB(DATE(${col}), INTERVAL WEEKDAY(${col}) DAY)` : `DATE_FORMAT(${col}, '%Y-%m-01')`);

/** Every bucket label between two dates, so empty days still show as zero. */
export function bucketKeys(w: Window): string[] {
  const out: string[] = [];
  const end = new Date(`${w.to}T00:00:00Z`);
  const cur = new Date(`${w.from}T00:00:00Z`);
  if (w.bucket === "week") cur.setUTCDate(cur.getUTCDate() - ((cur.getUTCDay() + 6) % 7));
  if (w.bucket === "month") cur.setUTCDate(1);
  while (cur <= end) {
    out.push(ymd(cur));
    if (w.bucket === "day") cur.setUTCDate(cur.getUTCDate() + 1);
    else if (w.bucket === "week") cur.setUTCDate(cur.getUTCDate() + 7);
    else cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return out;
}
export const labelFor = (k: string, b: Bucket) => {
  const d = new Date(`${k}T00:00:00Z`);
  return b === "month" ? d.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
};
const chan = (c: Channel) => (c === "all" ? "" : ` AND o.order_type = '${c}'`); // c is one of four constants

const fill = (keys: string[], rows: { k: string; v: number }[]) => {
  const m = new Map(rows.map((r) => [String(r.k).slice(0, 10), Number(r.v)]));
  return keys.map((k) => m.get(k) ?? 0);
};

export type Totals = { orders: number; gmv: number; signups: number; active: number; planRevenue: number };

export async function totals(from: string, to: string, channel: Channel): Promise<Totals> {
  const o = await one<{ n: number; g: number }>(
    `SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN o.status NOT IN (5,6) THEN o.total_amount END), 0) AS g FROM order_list o WHERE DATE(o.date_created) BETWEEN ? AND ?${chan(channel)}`, [from, to]);
  const su = await one<{ n: number }>(`SELECT ${SIGNUP_TYPES.map((t) => `(SELECT COUNT(*) FROM ${t.table} WHERE ${t.where} AND DATE(${t.at}) BETWEEN ? AND ?)`).join(" + ")} AS n`, SIGNUP_TYPES.flatMap(() => [from, to]));
  const ac = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM (
       SELECT user_role AS r, user_id AS i FROM sky_sessions WHERE user_id IS NOT NULL AND DATE(first_seen) BETWEEN ? AND ?
       UNION SELECT 'customer', client_id FROM order_list WHERE client_id IS NOT NULL AND user_type = 'customer' AND DATE(date_created) BETWEEN ? AND ?
     ) x`, [from, to, from, to]);
  const pr = await one<{ s: number }>("SELECT COALESCE(SUM(total), 0) AS s FROM sky_payments WHERE status = 'paid' AND purpose IN ('plan','subscription_cycle') AND DATE(COALESCE(paid_at, created_at)) BETWEEN ? AND ?", [from, to]);
  return { orders: Number(o?.n ?? 0), gmv: Number(o?.g ?? 0), signups: Number(su?.n ?? 0), active: Number(ac?.n ?? 0), planRevenue: Number(pr?.s ?? 0) };
}

export async function ordersSeries(w: Window, channel: Channel) {
  const keys = bucketKeys(w);
  const rows = await query<{ k: string; n: number; g: number }>(
    `SELECT ${bucketSql("o.date_created", w.bucket)} AS k, COUNT(*) AS n, COALESCE(SUM(CASE WHEN o.status NOT IN (5,6) THEN o.total_amount END), 0) AS g FROM order_list o WHERE DATE(o.date_created) BETWEEN ? AND ?${chan(channel)} GROUP BY k`, [w.from, w.to]);
  return { keys, orders: fill(keys, rows.map((r) => ({ k: r.k, v: r.n }))), gmv: fill(keys, rows.map((r) => ({ k: r.k, v: r.g }))) };
}

export async function signupsSeries(w: Window) {
  const keys = bucketKeys(w);
  const out: { key: string; label: string; values: number[]; total: number }[] = [];
  for (const t of SIGNUP_TYPES) {
    const rows = await query<{ k: string; n: number }>(`SELECT ${bucketSql(t.at, w.bucket)} AS k, COUNT(*) AS n FROM ${t.table} WHERE ${t.where} AND DATE(${t.at}) BETWEEN ? AND ? GROUP BY k`, [w.from, w.to]).catch(() => []);
    const values = fill(keys, rows.map((r) => ({ k: r.k, v: r.n })));
    out.push({ key: t.key, label: t.label, values, total: values.reduce((a, b) => a + b, 0) });
  }
  return { keys, series: out };
}

export async function activeSeries(w: Window) {
  const keys = bucketKeys(w);
  const rows = await query<{ k: string; n: number }>(
    `SELECT k, COUNT(DISTINCT CONCAT(r, ':', i)) AS n FROM (
       SELECT ${bucketSql("first_seen", w.bucket)} AS k, user_role AS r, user_id AS i FROM sky_sessions WHERE user_id IS NOT NULL AND DATE(first_seen) BETWEEN ? AND ?
       UNION ALL SELECT ${bucketSql("date_created", w.bucket)}, 'customer', client_id FROM order_list WHERE client_id IS NOT NULL AND user_type = 'customer' AND DATE(date_created) BETWEEN ? AND ?
     ) x GROUP BY k`, [w.from, w.to, w.from, w.to]).catch(() => []);
  const vis = await query<{ k: string; n: number }>(`SELECT ${bucketSql("first_seen", w.bucket)} AS k, COUNT(*) AS n FROM sky_sessions WHERE DATE(first_seen) BETWEEN ? AND ? GROUP BY k`, [w.from, w.to]).catch(() => []);
  return { keys, members: fill(keys, rows.map((r) => ({ k: r.k, v: r.n }))), visits: fill(keys, vis.map((r) => ({ k: r.k, v: r.n }))) };
}

export async function planSeries(w: Window) {
  const keys = bucketKeys(w);
  const rev = await query<{ k: string; s: number }>(
    `SELECT ${bucketSql("COALESCE(paid_at, created_at)", w.bucket)} AS k, SUM(total) AS s FROM sky_payments WHERE status = 'paid' AND purpose IN ('plan','subscription_cycle') AND DATE(COALESCE(paid_at, created_at)) BETWEEN ? AND ? GROUP BY k`, [w.from, w.to]).catch(() => []);
  const acts = await query<{ k: string; plan_id: string; n: number }>(
    `SELECT ${bucketSql("created_at", w.bucket)} AS k, plan_id, COUNT(*) AS n FROM sky_plan_subscriptions WHERE DATE(created_at) BETWEEN ? AND ? GROUP BY k, plan_id`, [w.from, w.to]).catch(() => []);
  const plans = [...new Set(acts.map((a) => a.plan_id))];
  const mrr = await one<{ s: number; n: number }>(
    `SELECT COALESCE(SUM(p.plan_price), 0) AS s, COUNT(*) AS n FROM eb_vendor_list e JOIN subscription_plans p ON p.plan_id = COALESCE(e.sky_plan, e.subscription_plan) AND p.plan_type = 'eb_vendor'
     WHERE e.is_active = 1 AND e.subscription_end_date >= CURDATE() AND COALESCE(e.subscription_id, '') NOT LIKE 'TRIAL%' AND COALESCE(e.subscription_id, '') NOT LIKE 'FREE-%'`).catch(() => null);
  return {
    keys, revenue: fill(keys, rev.map((r) => ({ k: r.k, v: r.s }))),
    activations: plans.map((p) => ({ name: p, values: fill(keys, acts.filter((a) => a.plan_id === p).map((a) => ({ k: a.k, v: a.n }))) })),
    mrr: Number(mrr?.s ?? 0), paidPlans: Number(mrr?.n ?? 0),
  };
}

export async function byCategory(from: string, to: string, channel: Channel) {
  return query<{ label: string; v: number; n: number }>(
    `SELECT COALESCE(c.name, 'Uncategorised') AS label, SUM(oi.total) AS v, COUNT(DISTINCT o.id) AS n FROM order_items oi JOIN order_list o ON o.id = oi.order_id JOIN product_list p ON p.id = oi.product_id LEFT JOIN category_list c ON c.id = p.category_id
     WHERE o.status NOT IN (5,6) AND DATE(o.date_created) BETWEEN ? AND ?${chan(channel)} GROUP BY label ORDER BY v DESC LIMIT 8`, [from, to]).catch(() => []);
}

/** Indian PIN prefix → state (first two digits, with a few three-digit exceptions). Good enough for a heat view of where orders go. */
const PIN2: Record<string, string> = {
  "11": "Delhi", "12": "Haryana", "13": "Haryana", "14": "Punjab", "15": "Punjab", "16": "Punjab / Chandigarh", "17": "Himachal Pradesh", "18": "Jammu & Kashmir", "19": "Jammu & Kashmir",
  "20": "Uttar Pradesh", "21": "Uttar Pradesh", "22": "Uttar Pradesh", "23": "Uttar Pradesh", "24": "Uttar Pradesh", "25": "Uttar Pradesh", "26": "Uttar Pradesh", "27": "Uttar Pradesh", "28": "Uttar Pradesh",
  "30": "Rajasthan", "31": "Rajasthan", "32": "Rajasthan", "33": "Rajasthan", "34": "Rajasthan", "36": "Gujarat", "37": "Gujarat", "38": "Gujarat", "39": "Gujarat",
  "40": "Maharashtra", "41": "Maharashtra", "42": "Maharashtra", "43": "Maharashtra", "44": "Maharashtra", "45": "Madhya Pradesh", "46": "Madhya Pradesh", "47": "Madhya Pradesh", "48": "Madhya Pradesh", "49": "Chhattisgarh",
  "50": "Telangana", "51": "Andhra Pradesh", "52": "Andhra Pradesh", "53": "Andhra Pradesh", "56": "Karnataka", "57": "Karnataka", "58": "Karnataka", "59": "Karnataka",
  "60": "Tamil Nadu", "61": "Tamil Nadu", "62": "Tamil Nadu", "63": "Tamil Nadu", "64": "Tamil Nadu", "67": "Kerala", "68": "Kerala", "69": "Kerala",
  "70": "West Bengal", "71": "West Bengal", "72": "West Bengal", "73": "West Bengal", "74": "West Bengal", "75": "Odisha", "76": "Odisha", "77": "Odisha", "78": "Assam", "79": "North-East",
  "80": "Bihar", "81": "Bihar", "82": "Bihar", "83": "Jharkhand", "84": "Bihar", "85": "Jharkhand",
};
export const stateFromPin = (pin: string) => (/^24[4678]|^26[23]/.test(pin) ? "Uttarakhand" : /^403/.test(pin) ? "Goa" : /^605/.test(pin) ? "Puducherry" : PIN2[pin.slice(0, 2)] ?? "Other / unknown");

export async function byState(from: string, to: string, channel: Channel) {
  const rows = await query<{ pin: string | null; v: number; n: number }>(
    `SELECT SUBSTRING(REGEXP_SUBSTR(o.delivery_address, '[0-9]{6}'), 1, 3) AS pin, SUM(o.total_amount) AS v, COUNT(*) AS n FROM order_list o
     WHERE o.status NOT IN (5,6) AND DATE(o.date_created) BETWEEN ? AND ?${chan(channel)} GROUP BY pin`, [from, to]).catch(() => []);
  const m = new Map<string, { label: string; v: number; n: number }>();
  for (const r of rows) {
    const s = r.pin ? stateFromPin(r.pin) : "Other / unknown";
    const cur = m.get(s) ?? { label: s, v: 0, n: 0 };
    cur.v += Number(r.v);
    cur.n += Number(r.n);
    m.set(s, cur);
  }
  return [...m.values()].sort((a, b) => b.v - a.v).slice(0, 8);
}

export async function byUserType(from: string, to: string) {
  return query<{ label: string; v: number; n: number }>(
    `SELECT CASE o.user_type WHEN 'network' THEN 'Network members' ELSE 'Shoppers' END AS label, SUM(CASE WHEN o.status NOT IN (5,6) THEN o.total_amount END) AS v, COUNT(*) AS n FROM order_list o WHERE DATE(o.date_created) BETWEEN ? AND ? GROUP BY label ORDER BY v DESC`, [from, to]).catch(() => []);
}

/* Cohorts: members who signed up in month M, and the share who were active (visited or ordered) in M, M+1 … M+5. */
export type CohortRow = { month: string; size: number; cells: (number | null)[] };
export async function cohorts(type: "customer" | "entrepreneur" | "network"): Promise<CohortRow[]> {
  const t = SIGNUP_TYPES.find((x) => x.key === type)!;
  const first = new Date();
  first.setUTCDate(1);
  first.setUTCMonth(first.getUTCMonth() - 5);
  const from = ymd(first);
  const members = await query<{ id: number; m: string }>(`SELECT id, DATE_FORMAT(${t.at}, '%Y-%m') AS m FROM ${t.table} WHERE ${t.where} AND ${t.at} >= ? LIMIT 20000`, [from]).catch(() => []);
  if (!members.length) return [];
  const ids = members.map((x) => x.id);
  const act =
    type === "customer"
      ? await query<{ id: number; m: string }>(`SELECT client_id AS id, DATE_FORMAT(date_created, '%Y-%m') AS m FROM order_list WHERE user_type = 'customer' AND client_id IN (?) GROUP BY id, m
           UNION SELECT user_id, DATE_FORMAT(first_seen, '%Y-%m') FROM sky_sessions WHERE user_role = 'customer' AND user_id IN (?) GROUP BY user_id, 2`, [ids, ids]).catch(() => [])
      : type === "entrepreneur"
        ? await query<{ id: number; m: string }>(`SELECT CAST(source_user_id AS UNSIGNED) AS id, DATE_FORMAT(date_created, '%Y-%m') AS m FROM order_list WHERE source = 'storefront' AND CAST(source_user_id AS UNSIGNED) IN (?) GROUP BY id, m
             UNION SELECT user_id, DATE_FORMAT(first_seen, '%Y-%m') FROM sky_sessions WHERE user_role = 'entrepreneur' AND user_id IN (?) GROUP BY user_id, 2`, [ids, ids]).catch(() => [])
        : await query<{ id: number; m: string }>(`SELECT mo.member_id AS id, DATE_FORMAT(o.date_created, '%Y-%m') AS m FROM mlm_orders mo JOIN order_list o ON o.id = mo.order_id WHERE mo.member_id IN (?) GROUP BY id, m
             UNION SELECT user_id, DATE_FORMAT(first_seen, '%Y-%m') FROM sky_sessions WHERE user_role = 'network' AND user_id IN (?) GROUP BY user_id, 2`, [ids, ids]).catch(() => []);
  const actByMember = new Map<number, Set<string>>();
  for (const a of act) (actByMember.get(Number(a.id)) ?? actByMember.set(Number(a.id), new Set()).get(Number(a.id))!).add(a.m);
  const months = [...new Set(members.map((x) => x.m))].sort();
  const nowM = new Date().toISOString().slice(0, 7);
  const add = (m: string, k: number) => {
    const [y, mo] = m.split("-").map(Number) as [number, number];
    const d = new Date(Date.UTC(y, mo - 1 + k, 1));
    return d.toISOString().slice(0, 7);
  };
  return months.map((m) => {
    const group = members.filter((x) => x.m === m);
    return {
      month: m, size: group.length,
      cells: Array.from({ length: 6 }, (_, k) => {
        const target = add(m, k);
        if (target > nowM) return null;
        const n = group.filter((g) => actByMember.get(Number(g.id))?.has(target)).length;
        return group.length ? Math.round((n / group.length) * 100) : 0;
      }),
    };
  });
}

/* Funnel: visit → sign-up → plan → first order, for the chosen range. */
export async function funnel(from: string, to: string) {
  const visits = Number((await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_sessions WHERE DATE(first_seen) BETWEEN ? AND ?", [from, to]).catch(() => null))?.n ?? 0);
  const signups = Number((await one<{ n: number }>(`SELECT ${SIGNUP_TYPES.map((t) => `(SELECT COUNT(*) FROM ${t.table} WHERE ${t.where} AND DATE(${t.at}) BETWEEN ? AND ?)`).join(" + ")} AS n`, SIGNUP_TYPES.flatMap(() => [from, to])).catch(() => null))?.n ?? 0);
  const planned = Number((await one<{ n: number }>("SELECT COUNT(DISTINCT e.id) AS n FROM eb_vendor_list e WHERE DATE(e.registration_date) BETWEEN ? AND ? AND (COALESCE(e.subscription_id, '') NOT LIKE 'TRIAL%' OR EXISTS (SELECT 1 FROM sky_plan_subscriptions s WHERE s.entrepreneur_id = e.id))", [from, to]).catch(() => null))?.n ?? 0);
  const ordered = Number((await one<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM client_list c WHERE c.delete_flag = 0 AND DATE(c.date_created) BETWEEN ? AND ? AND EXISTS (SELECT 1 FROM order_list o WHERE o.client_id = c.id AND o.user_type = 'customer'))
          + (SELECT COUNT(*) FROM m_vendor_list m WHERE DATE(m.registration_date) BETWEEN ? AND ? AND EXISTS (SELECT 1 FROM mlm_orders mo WHERE mo.member_id = m.id)) AS n`, [from, to, from, to]).catch(() => null))?.n ?? 0);
  return { visits, signups, planned, ordered };
}
