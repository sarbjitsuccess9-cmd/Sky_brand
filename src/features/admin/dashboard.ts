import "server-only";
import { cache } from "react";
import { one, query } from "@/lib/db";
import { env } from "@/lib/env";
import { mailEnabled } from "@/features/auth/mail";
import { flag } from "./flags";

/** Reads for the admin dashboard widgets (src/features/admin/widgets.ts). Everything here is read-only. */

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function dayKeys(days: number): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    out.push(keyOf(d));
  }
  return out;
}
/** Fill a `{d, n}` result set into a fixed-length daily array. */
function fill(rows: { d: string; n: number }[], days: number): number[] {
  const m = new Map(rows.map((r) => [String(r.d).slice(0, 10), Number(r.n)]));
  return dayKeys(days).map((k) => m.get(k) ?? 0);
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** % change of the last half vs the half before (null when there is no baseline). */
export function delta(series: number[]): number | null {
  const h = Math.floor(series.length / 2);
  const prev = sum(series.slice(0, h));
  const cur = sum(series.slice(h));
  return prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : null;
}

export type Kpi = {
  id: string; label: string; module: string; href: string; value: number; kind: "inr" | "count"; series: number[] | null;
  /** % change: last 30 days vs the 30 before (series spans 60 days when set) */
  deltaPct: number | null; hint: string; tone: "brand" | "ok" | "warn" | "sale"; good?: "up" | "down";
};

const WINDOW = 60;
async function series(sql: string): Promise<number[]> {
  try {
    return fill(await query<{ d: string; n: number }>(sql, [WINDOW - 1]), WINDOW);
  } catch {
    return Array(WINDOW).fill(0);
  }
}

export async function kpis(): Promise<Kpi[]> {
  const [gmv, orders, cust, ent, vend, ret, net, planRev, snap] = await Promise.all([
    series("SELECT DATE(date_created) AS d, COALESCE(SUM(CASE WHEN status NOT IN (5,6) THEN total_amount END),0) AS n FROM order_list WHERE date_created >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(date_created)"),
    series("SELECT DATE(date_created) AS d, COUNT(*) AS n FROM order_list WHERE date_created >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(date_created)"),
    series("SELECT DATE(date_created) AS d, COUNT(*) AS n FROM client_list WHERE delete_flag = 0 AND date_created >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(date_created)"),
    series("SELECT DATE(registration_date) AS d, COUNT(*) AS n FROM eb_vendor_list WHERE registration_date >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(registration_date)"),
    series("SELECT DATE(date_created) AS d, COUNT(*) AS n FROM vendor_list WHERE date_created >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(date_created)"),
    series("SELECT DATE(registration_date) AS d, COUNT(*) AS n FROM b_vendor_list WHERE registration_date >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(registration_date)"),
    series("SELECT DATE(registration_date) AS d, COUNT(*) AS n FROM m_vendor_list WHERE registration_date >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(registration_date)"),
    series("SELECT DATE(paid_at) AS d, COALESCE(SUM(total),0) AS n FROM sky_payments WHERE status = 'paid' AND purpose IN ('plan','subscription_cycle') AND paid_at >= CURDATE() - INTERVAL ? DAY GROUP BY DATE(paid_at)"),
    one<Record<string, number>>(`SELECT
      (SELECT COUNT(*) FROM eb_vendor_list WHERE subscription_id NOT LIKE 'TRIAL%' AND subscription_end_date >= CURDATE()) AS plans_paid,
      (SELECT COUNT(*) FROM eb_vendor_list WHERE subscription_id LIKE 'TRIAL%' AND subscription_end_date >= CURDATE()) AS plans_trial,
      (SELECT COUNT(*) FROM partner_leads WHERE status = 'new') AS leads_new,
      (SELECT COUNT(*) FROM partner_leads WHERE status <> 'closed') AS leads_open,
      (SELECT COUNT(*) FROM user_registrations WHERE status = 'pending') AS docs_pending,
      (SELECT COUNT(*) FROM sky_chat_threads WHERE status IN ('open','queued','assigned')) AS chats_open,
      (SELECT COUNT(*) FROM sky_requests WHERE status IN ('requested','assigned','in_progress')) AS requests_open,
      (SELECT COUNT(*) FROM sky_callback_requests WHERE status = 'new') AS callbacks_new,
      (SELECT COUNT(*) FROM order_list WHERE status = 0) AS orders_pending`).catch(() => null),
  ]);
  const users = gmv.map((_, i) => cust[i]! + ent[i]! + vend[i]! + ret[i]! + net[i]!);
  const half = (a: number[]) => sum(a.slice(WINDOW / 2));
  const dPct = (a: number[]) => {
    const prev = sum(a.slice(0, WINDOW / 2));
    const cur = half(a);
    return prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : null;
  };
  const s = snap ?? {};
  const n = (k: string) => Number(s[k] ?? 0);
  return [
    { id: "gmv", label: "GMV · 30 days", module: "orders", href: "/admin/orders", value: half(gmv), kind: "inr", series: gmv, deltaPct: dPct(gmv), hint: "Order value, cancelled excluded", tone: "brand" },
    { id: "orders", label: "Orders · 30 days", module: "orders", href: "/admin/orders", value: half(orders), kind: "count", series: orders, deltaPct: dPct(orders), hint: `${n("orders_pending")} waiting to be confirmed`, tone: "brand" },
    { id: "plan_revenue", label: "Plan revenue · 30 days", module: "plans", href: "/admin/plans", value: half(planRev), kind: "inr", series: planRev, deltaPct: dPct(planRev), hint: "Paid plans and renewals", tone: "ok" },
    { id: "new_users", label: "New people · 30 days", module: "customers", href: "/admin/entrepreneurs", value: half(users), kind: "count", series: users, deltaPct: dPct(users), hint: `${half(cust)} shoppers · ${half(ent)} entrepreneurs · ${half(vend) + half(ret)} sellers · ${half(net)} network`, tone: "ok" },
    { id: "plans", label: "Active paid plans", module: "plans", href: "/admin/entrepreneurs", value: n("plans_paid"), kind: "count", series: null, deltaPct: null, hint: `${n("plans_trial")} more on a free trial`, tone: "ok" },
    { id: "leads", label: "Open leads & enquiries", module: "leads", href: "/admin/leads", value: n("leads_open"), kind: "count", series: null, deltaPct: null, hint: `${n("leads_new")} brand new`, tone: n("leads_new") > 0 ? "warn" : "brand", good: "down" },
    { id: "support", label: "Open support", module: "support", href: "/admin/support", value: n("chats_open") + n("requests_open") + n("callbacks_new"), kind: "count", series: null, deltaPct: null, hint: `${n("chats_open")} chats · ${n("requests_open")} requests · ${n("callbacks_new")} callbacks`, tone: n("chats_open") + n("callbacks_new") > 0 ? "warn" : "brand", good: "down" },
    { id: "docs", label: "Documents to review", module: "documents", href: "/admin/documents?status=pending", value: n("docs_pending"), kind: "count", series: null, deltaPct: null, hint: "Waiting on Sky staff", tone: n("docs_pending") > 0 ? "warn" : "brand", good: "down" },
  ];
}

/* ── Needs attention ────────────────────────────────────────────────────────── */
export type Attention = { label: string; count: number; href: string; module: string; oldest: string | null; tone: "sale" | "warn" | "brand" };
// The admin layout (sidebar badges) and the dashboard both ask for this in the same request: one query per request.
export const attentionCounts = cache(async (): Promise<Attention[]> => {
  const r = await one<Record<string, number | string | null>>(`SELECT
    (SELECT COUNT(*) FROM order_list WHERE status = 0) AS orders, (SELECT MIN(date_created) FROM order_list WHERE status = 0) AS orders_old,
    (SELECT COUNT(*) FROM user_registrations WHERE status = 'pending') AS docs, (SELECT MIN(submitted_at) FROM user_registrations WHERE status = 'pending') AS docs_old,
    (SELECT COUNT(*) FROM eb_messages WHERE sender = 'user' AND read_at IS NULL) AS msgs, (SELECT MIN(created_at) FROM eb_messages WHERE sender = 'user' AND read_at IS NULL) AS msgs_old,
    (SELECT COUNT(*) FROM eb_meetings WHERE status = 'requested') AS meets,
    (SELECT COUNT(*) FROM partner_leads WHERE status = 'new') AS leads, (SELECT MIN(created_at) FROM partner_leads WHERE status = 'new') AS leads_old,
    (SELECT COUNT(*) FROM sky_chat_threads WHERE status IN ('queued','open') AND (assigned_admin IS NULL OR assigned_admin = 0)) AS chats, (SELECT MIN(created_at) FROM sky_chat_threads WHERE status IN ('queued','open') AND (assigned_admin IS NULL OR assigned_admin = 0)) AS chats_old,
    (SELECT COUNT(*) FROM sky_callback_requests WHERE status = 'new') AS calls, (SELECT MIN(created_at) FROM sky_callback_requests WHERE status = 'new') AS calls_old,
    (SELECT COUNT(*) FROM sky_requests WHERE status = 'requested') AS reqs, (SELECT MIN(created_at) FROM sky_requests WHERE status = 'requested') AS reqs_old,
    (SELECT COUNT(*) FROM sky_payments WHERE status = 'offline_pending') AS offline, (SELECT MIN(created_at) FROM sky_payments WHERE status = 'offline_pending') AS offline_old,
    (SELECT COUNT(*) FROM sky_payments WHERE status = 'failed' AND created_at >= NOW() - INTERVAL 7 DAY) AS failed,
    (SELECT COUNT(*) FROM sky_loan_applications WHERE status IN ('submitted','documents_received')) AS loans, (SELECT MIN(created_at) FROM sky_loan_applications WHERE status IN ('submitted','documents_received')) AS loans_old,
    (SELECT COUNT(*) FROM eb_vendor_list WHERE subscription_end_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 7 DAY) AS expiring`).catch(() => null);
  const g = (k: string) => Number(r?.[k] ?? 0);
  const o = (k: string) => (r?.[k] as string | null) ?? null;
  const list: Attention[] = [
    { label: "Orders waiting to be confirmed", count: g("orders"), href: "/admin/orders?status=0", module: "orders", oldest: o("orders_old"), tone: "sale" },
    { label: "Chats nobody has picked up", count: g("chats"), href: "/admin/support", module: "support", oldest: o("chats_old"), tone: "sale" },
    { label: "Callback requests", count: g("calls"), href: "/admin/support", module: "support", oldest: o("calls_old"), tone: "warn" },
    { label: "Support requests waiting", count: g("reqs"), href: "/admin/support", module: "support", oldest: o("reqs_old"), tone: "warn" },
    { label: "Documents to review", count: g("docs"), href: "/admin/documents?status=pending", module: "documents", oldest: o("docs_old"), tone: "warn" },
    { label: "Offline payments to confirm", count: g("offline"), href: "/admin/support", module: "support", oldest: o("offline_old"), tone: "warn" },
    { label: "Failed payments · 7 days", count: g("failed"), href: "/admin/support", module: "support", oldest: null, tone: "sale" },
    { label: "Unread messages from entrepreneurs", count: g("msgs"), href: "/admin/messages", module: "messages", oldest: o("msgs_old"), tone: "warn" },
    { label: "Meetings to confirm", count: g("meets"), href: "/admin/meetings?status=requested", module: "entrepreneurs", oldest: null, tone: "warn" },
    { label: "New leads", count: g("leads"), href: "/admin/leads?status=new", module: "leads", oldest: o("leads_old"), tone: "brand" },
    { label: "Loan applications to review", count: g("loans"), href: "/admin/lender-desk", module: "finance", oldest: o("loans_old"), tone: "brand" },
    { label: "Plans ending within 7 days", count: g("expiring"), href: "/admin/entrepreneurs?trial=expiring", module: "plans", oldest: null, tone: "brand" },
  ];
  return list;
});

/* ── System health ──────────────────────────────────────────────────────────── */
export type Health = { id: string; label: string; state: "ok" | "warn" | "off"; detail: string; href?: string };
export async function systemHealth(): Promise<Health[]> {
  const t0 = Date.now();
  let db: Health;
  try {
    await one("SELECT 1 AS ok");
    const ms = Date.now() - t0;
    db = { id: "db", label: "Database", state: ms > 800 ? "warn" : "ok", detail: `Answering in ${ms} ms` };
  } catch {
    db = { id: "db", label: "Database", state: "warn", detail: "Not answering" };
  }
  const fcm = Boolean(process.env.FCM_SERVICE_ACCOUNT_JSON || process.env.FCM_SERVICE_ACCOUNT_PATH);
  const rz = Boolean(env.razorpay.keyId && env.razorpay.keySecret);
  const mail = mailEnabled();
  const maint = await flag("maintenance_banner");
  const secret = Boolean(env.sessionSecret);
  const queue = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_payments WHERE status = 'created' AND created_at < NOW() - INTERVAL 1 DAY").catch(() => null);
  return [
    db,
    { id: "mail", label: "E-mail sending", state: mail ? "ok" : "off", detail: mail ? "Configured" : "Not set up — invites and resets only print to the server log", href: "/admin/settings" },
    { id: "pay", label: "Online payments", state: rz ? "ok" : "off", detail: rz ? "Razorpay keys present" : "Razorpay keys missing — only offline payments work" },
    { id: "push", label: "Push notifications", state: fcm ? "ok" : "off", detail: fcm ? "Firebase configured" : "Firebase not configured" },
    { id: "session", label: "Session secret", state: secret ? "ok" : env.isProd ? "warn" : "off", detail: secret ? "Set" : env.isProd ? "Missing in production" : "Using the dev default" },
    { id: "stale", label: "Abandoned payments", state: Number(queue?.n ?? 0) > 20 ? "warn" : "ok", detail: `${Number(queue?.n ?? 0)} older than a day` },
    { id: "maint", label: "Maintenance banner", state: maint ? "warn" : "ok", detail: maint ? "Visible to everyone" : "Off", href: "/admin/flags" },
  ];
}

export async function myWidgetPrefs(uid: number): Promise<{ hidden: string[] }> {
  try {
    const r = await one<{ prefs: string | null }>("SELECT prefs FROM sky_staff_profiles WHERE user_id = ?", [uid]);
    const p = r?.prefs ? JSON.parse(r.prefs) : {};
    return { hidden: Array.isArray(p.hiddenWidgets) ? p.hiddenWidgets.map(String) : [] };
  } catch {
    return { hidden: [] };
  }
}

export async function recentStaffActions(limit = 8) {
  return query<{ id: number; staff_name: string | null; action: string; detail: string | null; module: string | null; created_at: string }>(
    "SELECT id, staff_name, action, detail, module, created_at FROM sky_audit_log ORDER BY id DESC LIMIT ?",
    [limit],
  ).catch(() => []);
}
