import "server-only";
import { query } from "@/lib/db";
import { statusLabel } from "@/features/orders/status";
import { OWNER_COLUMN, ROLE_DEFS, userHref, type UserRole } from "./roles";
import type { TimelineItem } from "./types";

export const TIMELINE_KINDS: { key: string; label: string }[] = [
  { key: "account", label: "Account" }, { key: "orders", label: "Orders" }, { key: "payments", label: "Payments" }, { key: "plan", label: "Plan" },
  { key: "sessions", label: "Visits" }, { key: "support", label: "Support" }, { key: "enquiries", label: "Enquiries" }, { key: "chats", label: "Chats" },
  { key: "documents", label: "Documents" }, { key: "wallet", label: "Wallet" }, { key: "funding", label: "Funding" }, { key: "learning", label: "Learning" },
  { key: "notifications", label: "Notifications" }, { key: "notes", label: "Notes" }, { key: "admin", label: "Staff actions" },
];

const inr = (n: unknown) => `₹${Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const at = (v: unknown) => String(v ?? "").slice(0, 19);
const safe = async <T>(p: Promise<T[]>): Promise<T[]> =>
  p.catch((e: Error) => {
    console.error("[users360] query failed:", e.message);
    return [];
  });

type Loader = (role: UserRole, id: number, since: string | null) => Promise<TimelineItem[]>;
const sinceSql = (col: string, since: string | null) => (since ? ` AND ${col} >= ?` : "");
const sp = (since: string | null): unknown[] => (since ? [since] : []);

const LOADERS: Record<string, Loader> = {
  account: async (role, id) => {
    const d = ROLE_DEFS[role];
    const r = await safe(query<{ c: string | null; l: string | null }>(`SELECT ${d.created} AS c, ${d.lastLogin} AS l FROM ${d.table} WHERE id = ?`, [id]));
    const out: TimelineItem[] = [];
    if (r[0]?.c) out.push({ at: at(r[0].c), kind: "account", title: "Account created", tone: "ok" });
    if (r[0]?.l) out.push({ at: at(r[0].l), kind: "account", title: "Last sign-in", tone: "muted" });
    return out;
  },
  orders: async (role, id, since) => {
    const base = "SELECT o.id, o.code, o.status, o.total_amount AS total, o.date_created AS at";
    let rows: { id: number; code: string; status: number; total: number; at: string }[] = [];
    if (role === "customer") rows = await safe(query(`${base} FROM order_list o WHERE o.client_id = ? AND o.user_type = 'customer'${sinceSql("o.date_created", since)} ORDER BY o.id DESC LIMIT 40`, [id, ...sp(since)]));
    else if (role === "network") rows = await safe(query(`${base} FROM mlm_orders mo JOIN order_list o ON o.id = mo.order_id WHERE mo.member_id = ?${sinceSql("o.date_created", since)} ORDER BY o.id DESC LIMIT 40`, [id, ...sp(since)]));
    else if (OWNER_COLUMN[role]) rows = await safe(query(`SELECT o.id, o.code, o.status, SUM(oi.total) AS total, o.date_created AS at FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id WHERE p.${OWNER_COLUMN[role]} = ?${sinceSql("o.date_created", since)} GROUP BY o.id ORDER BY o.id DESC LIMIT 40`, [id, ...sp(since)]));
    const sells = role !== "customer" && role !== "network";
    return rows.map((o) => ({ at: at(o.at), kind: "orders", title: `${sells ? "Order received" : "Order placed"} ${o.code}`, detail: `${inr(o.total)} · ${statusLabel(Number(o.status))}`, href: `/admin/orders/${o.id}`, tone: Number(o.status) === 5 ? "sale" : "brand" }));
  },
  payments: async (role, id, since) => (await safe(query<{ id: number; purpose: string; total: number; status: string; at: string }>(
    `SELECT id, purpose, total, status, COALESCE(paid_at, created_at) AS at FROM sky_payments WHERE payer_role = ? AND payer_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 40`, [role, id, ...sp(since)])))
    .map((p) => ({ at: at(p.at), kind: "payments", title: `Payment ${p.status.replace("_", " ")} · ${inr(p.total)}`, detail: p.purpose, tone: p.status === "paid" ? "ok" : p.status === "failed" ? "sale" : "warn" })),
  plan: async (role, id, since) => role !== "entrepreneur" ? [] : (await safe(query<{ plan_id: string; kind: string; ends_on: string | null; created_at: string }>(
    `SELECT plan_id, kind, ends_on, created_at FROM sky_plan_subscriptions WHERE entrepreneur_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [id, ...sp(since)])))
    .map((s) => ({ at: at(s.created_at), kind: "plan", title: `Plan ${s.plan_id} (${s.kind})`, detail: s.ends_on ? `until ${s.ends_on}` : undefined, tone: "brand" as const })),
  sessions: async (role, id, since) => (await safe(query<{ id: number; first_seen: string; device: string; city: string | null; landing: string | null; page_count: number }>(
    `SELECT id, first_seen, device, city, landing, page_count FROM sky_sessions WHERE user_role = ? AND user_id = ?${sinceSql("first_seen", since)} ORDER BY id DESC LIMIT 40`, [role, id, ...sp(since)])))
    .map((s) => ({ at: at(s.first_seen), kind: "sessions", title: `Visited on ${s.device}${s.city ? ` from ${s.city}` : ""}`, detail: `${s.page_count} pages${s.landing ? ` · landed on ${s.landing}` : ""}`, href: `${userHref(role, id, "sessions")}${userHref(role, id, "sessions").includes("?") ? "&" : "?"}session=${s.id}`, tone: "muted" as const })),
  support: async (role, id, since) => {
    const a = await safe(query<{ id: number; topic: string; status: string; at: string }>(`SELECT id, topic, status, created_at AS at FROM sky_chat_threads WHERE member_role = ? AND member_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)]));
    const b = await safe(query<{ id: number; topic: string; status: string; kind: string; at: string }>(`SELECT id, topic, status, kind, created_at AS at FROM sky_requests WHERE requester_role = ? AND requester_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)]));
    const c = await safe(query<{ id: number; topic: string; status: string; at: string }>(`SELECT id, topic, status, created_at AS at FROM sky_callback_requests WHERE member_role = ? AND member_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)]));
    return [
      ...a.map((x) => ({ at: at(x.at), kind: "support", title: `Live chat · ${x.topic}`, detail: x.status, href: `/admin/support?thread=${x.id}`, tone: "brand" as const })),
      ...b.map((x) => ({ at: at(x.at), kind: "support", title: `${x.kind === "callback" ? "Call-back" : "Request"} · ${x.topic}`, detail: x.status.replace("_", " "), tone: "brand" as const })),
      ...c.map((x) => ({ at: at(x.at), kind: "support", title: `Call-back asked · ${x.topic}`, detail: x.status, tone: "brand" as const })),
    ];
  },
  enquiries: async (role, id, since) => {
    const out: TimelineItem[] = [];
    if (role === "entrepreneur") (await safe(query<{ kind: string; name: string; status: string; at: string }>(`SELECT kind, name, status, created_at AS at FROM sky_store_enquiries WHERE owner_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [id, ...sp(since)]))).forEach((x) => out.push({ at: at(x.at), kind: "enquiries", title: `Store enquiry (${x.kind}) from ${x.name}`, detail: x.status, tone: "brand" }));
    if (role === "vendor" || role === "retailer") (await safe(query<{ buyer_name: string; status: string; at: string }>(`SELECT buyer_name, status, created_at AS at FROM seller_leads WHERE seller_role = ? AND seller_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)]))).forEach((x) => out.push({ at: at(x.at), kind: "enquiries", title: `Buyer lead from ${x.buyer_name}`, detail: x.status, tone: "brand" }));
    if (["entrepreneur", "vendor", "retailer", "network"].includes(role)) (await safe(query<{ name: string; platform: string; status: string; at: string }>(`SELECT name, platform, status, created_at AS at FROM leadgen_leads WHERE user_role = ? AND user_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)]))).forEach((x) => out.push({ at: at(x.at), kind: "enquiries", title: `Lead from ${x.platform}: ${x.name}`, detail: x.status, tone: "brand" }));
    return out;
  },
  chats: async (role, id, since) => (await safe(query<{ id: number; context_label: string | null; at: string; flags: number }>(
    `SELECT id, context_label, created_at AS at, flags FROM biz_threads WHERE ((a_role = ? AND a_id = ?) OR (b_role = ? AND b_id = ?))${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, role, id, ...sp(since)])))
    .map((t) => ({ at: at(t.at), kind: "chats", title: `Business chat started${t.context_label ? ` · ${t.context_label}` : ""}`, detail: t.flags ? `${t.flags} flagged` : undefined, href: `${userHref(role, id, "chats")}${userHref(role, id, "chats").includes("?") ? "&" : "?"}thread=${t.id}`, tone: t.flags ? ("warn" as const) : ("muted" as const) })),
  documents: async (role, id, since) => {
    const out: TimelineItem[] = [];
    if (role === "entrepreneur") (await safe(query<{ name: string; status: string; at: string }>(`SELECT t.name, r.status, r.submitted_at AS at FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id WHERE r.user_id = ?${sinceSql("r.submitted_at", since)} ORDER BY r.id DESC LIMIT 30`, [id, ...sp(since)]))).forEach((x) => out.push({ at: at(x.at), kind: "documents", title: `Document submitted · ${x.name}`, detail: x.status, tone: x.status === "approved" ? "ok" : "brand" }));
    if (role === "vendor" || role === "retailer") (await safe(query<{ doc_type: string; status: string; at: string }>(`SELECT doc_type, status, created_at AS at FROM seller_documents WHERE seller_role = ? AND seller_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)]))).forEach((x) => out.push({ at: at(x.at), kind: "documents", title: `Document added · ${x.doc_type}`, detail: x.status, tone: "brand" }));
    return out;
  },
  wallet: async (role, id, since) => role !== "network" ? [] : [
    ...(await safe(query<{ kind: string; amount: number; at: string; note: string | null }>(`SELECT kind, amount, created_at AS at, note FROM mlm_ledger WHERE member_id = ? AND kind <> 'leg_credit'${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 40`, [id, ...sp(since)])))
      .map((l) => ({ at: at(l.at), kind: "wallet", title: `${l.kind.replace(/_/g, " ")} ${l.amount >= 0 ? "+" : ""}${inr(l.amount)}`, detail: l.note ?? undefined, tone: l.amount >= 0 ? ("ok" as const) : ("warn" as const) })),
    ...(await safe(query<{ amount: number; status: string; at: string }>(`SELECT amount, status, requested_at AS at FROM mlm_withdrawals WHERE member_id = ?${sinceSql("requested_at", since)} ORDER BY id DESC LIMIT 20`, [id, ...sp(since)])))
      .map((w) => ({ at: at(w.at), kind: "wallet", title: `Withdrawal ${w.status} · ${inr(w.amount)}`, tone: "brand" as const })),
  ],
  funding: async (role, id, since) => (await safe(query<{ ref: string; amount_requested: number; status: string; at: string }>(
    `SELECT ref, amount_requested, status, created_at AS at FROM sky_loan_applications WHERE member_role = ? AND member_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 20`, [role, id, ...sp(since)])))
    .map((l) => ({ at: at(l.at), kind: "funding", title: `Loan ${l.ref} · ${inr(l.amount_requested)}`, detail: l.status.replace(/_/g, " "), tone: "brand" as const })),
  learning: async (role, id, since) => [
    ...(await safe(query<{ title: string; status: string; at: string }>(`SELECT t.title, e.status, e.created_at AS at FROM course_enrollments e JOIN tutorials t ON t.id = e.tutorial_id WHERE e.user_role = ? AND e.user_id = ?${sinceSql("e.created_at", since)} ORDER BY e.id DESC LIMIT 20`, [role, id, ...sp(since)])))
      .map((e) => ({ at: at(e.at), kind: "learning", title: `Enrolled · ${e.title}`, detail: e.status, tone: "brand" as const })),
    ...(await safe(query<{ title: string; status: string; at: string }>(`SELECT w.title, r.status, r.created_at AS at FROM webinar_registrations r JOIN webinars w ON w.id = r.webinar_id WHERE r.user_role = ? AND r.user_id = ?${sinceSql("r.created_at", since)} ORDER BY r.id DESC LIMIT 20`, [role, id, ...sp(since)])))
      .map((e) => ({ at: at(e.at), kind: "learning", title: `Webinar · ${e.title}`, detail: e.status, tone: "brand" as const })),
  ],
  notifications: async (role, id, since) => (await safe(query<{ title: string; topic: string; at: string; read_at: string | null }>(
    `SELECT title, topic, created_at AS at, read_at FROM sky_notifications WHERE user_role = ? AND user_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 40`, [role, id, ...sp(since)])))
    .map((n) => ({ at: at(n.at), kind: "notifications", title: `Notified: ${n.title}`, detail: `${n.topic}${n.read_at ? " · read" : ""}`, tone: "muted" as const })),
  notes: async (role, id, since) => (await safe(query<{ kind: string; body: string; staff_name: string; at: string }>(
    `SELECT kind, body, staff_name, created_at AS at FROM sky_user_notes WHERE user_role = ? AND user_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 30`, [role, id, ...sp(since)])))
    .map((n) => ({ at: at(n.at), kind: "notes", title: `${n.kind === "tag" ? "Tag" : "Note"} by ${n.staff_name}`, detail: n.body.slice(0, 140), tone: "dark" as const })),
  admin: async (role, id, since) => (await safe(query<{ action: string; field: string | null; reason: string | null; staff_name: string; at: string }>(
    `SELECT action, field, reason, staff_name, created_at AS at FROM sky_user_admin_log WHERE target_role = ? AND target_id = ?${sinceSql("created_at", since)} ORDER BY id DESC LIMIT 40`, [role, id, ...sp(since)])))
    .map((a) => ({ at: at(a.at), kind: "admin", title: `${a.staff_name}: ${a.action.replace("_", " ")}${a.field ? ` (${a.field})` : ""}`, detail: a.reason ?? undefined, tone: "dark" as const })),
};

export async function loadTimeline(role: UserRole, id: number, opts: { kinds?: string[]; days?: number; limit?: number } = {}): Promise<TimelineItem[]> {
  const kinds = (opts.kinds?.length ? opts.kinds : TIMELINE_KINDS.map((k) => k.key)).filter((k) => LOADERS[k]);
  const since = opts.days ? new Date(Date.now() - opts.days * 864e5).toISOString().slice(0, 19).replace("T", " ") : null;
  const parts = await Promise.all(kinds.map((k) => LOADERS[k]!(role, id, since).catch(() => [])));
  return parts.flat().sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, opts.limit ?? 150);
}
