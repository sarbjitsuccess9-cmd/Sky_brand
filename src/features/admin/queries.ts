import "server-only";
import { one, query } from "@/lib/db";

// Read-side SQL for the admin panel. Every page in src/app/admin/(panel) is behind requireRole("admin").

export const PAGE_SIZE = 25;

export function pageOf(raw: string | undefined) {
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/* ── Sidebar badges ───────────────────────────────────────────────────────────────── */
export type SidebarCounts = { docs: number; messages: number; leads: number; meetings: number; orders: number };
export async function sidebarCounts(): Promise<SidebarCounts> {
  const r = await one<SidebarCounts>(`SELECT
    (SELECT COUNT(*) FROM user_registrations WHERE status = 'pending') AS docs,
    (SELECT COUNT(*) FROM eb_messages WHERE sender = 'user' AND read_at IS NULL) AS messages,
    (SELECT COUNT(*) FROM partner_leads WHERE status = 'new') AS leads,
    (SELECT COUNT(*) FROM eb_meetings WHERE status = 'requested') AS meetings,
    (SELECT COUNT(*) FROM order_list WHERE status = 0) AS orders`);
  return r ?? { docs: 0, messages: 0, leads: 0, meetings: 0, orders: 0 };
}

/* ── Overview ─────────────────────────────────────────────────────────────────────── */
export type OverviewStats = {
  gmv_30: number;
  gmv_prev_30: number;
  gmv_all: number;
  orders_today: number;
  orders_30: number;
  orders_pending: number;
  aov_30: number;
  entrepreneurs: number;
  entrepreneurs_30: number;
  customers: number;
  trials_expiring: number;
  trials_active: number;
  docs_pending: number;
  leads_open: number;
  messages_unread: number;
  meetings_requested: number;
  products_live: number;
  storefronts_live: number;
};

export async function overviewStats(): Promise<OverviewStats> {
  const r = await one<OverviewStats>(`SELECT
    (SELECT COALESCE(SUM(total_amount),0) FROM order_list WHERE status NOT IN (5,6) AND date_created >= NOW() - INTERVAL 30 DAY) AS gmv_30,
    (SELECT COALESCE(SUM(total_amount),0) FROM order_list WHERE status NOT IN (5,6) AND date_created >= NOW() - INTERVAL 60 DAY AND date_created < NOW() - INTERVAL 30 DAY) AS gmv_prev_30,
    (SELECT COALESCE(SUM(total_amount),0) FROM order_list WHERE status NOT IN (5,6)) AS gmv_all,
    (SELECT COUNT(*) FROM order_list WHERE DATE(date_created) = CURDATE()) AS orders_today,
    (SELECT COUNT(*) FROM order_list WHERE date_created >= NOW() - INTERVAL 30 DAY) AS orders_30,
    (SELECT COUNT(*) FROM order_list WHERE status = 0) AS orders_pending,
    (SELECT COALESCE(AVG(total_amount),0) FROM order_list WHERE status NOT IN (5,6) AND date_created >= NOW() - INTERVAL 30 DAY) AS aov_30,
    (SELECT COUNT(*) FROM eb_vendor_list) AS entrepreneurs,
    (SELECT COUNT(*) FROM eb_vendor_list WHERE registration_date >= NOW() - INTERVAL 30 DAY) AS entrepreneurs_30,
    (SELECT COUNT(*) FROM client_list WHERE delete_flag = 0) AS customers,
    (SELECT COUNT(*) FROM eb_vendor_list WHERE subscription_id LIKE 'TRIAL%' AND subscription_end_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 14 DAY) AS trials_expiring,
    (SELECT COUNT(*) FROM eb_vendor_list WHERE subscription_id LIKE 'TRIAL%' AND subscription_end_date >= CURDATE()) AS trials_active,
    (SELECT COUNT(*) FROM user_registrations WHERE status = 'pending') AS docs_pending,
    (SELECT COUNT(*) FROM partner_leads WHERE status = 'new') AS leads_open,
    (SELECT COUNT(*) FROM eb_messages WHERE sender = 'user' AND read_at IS NULL) AS messages_unread,
    (SELECT COUNT(*) FROM eb_meetings WHERE status = 'requested') AS meetings_requested,
    (SELECT COUNT(*) FROM product_list WHERE status = 1 AND delete_flag = 0) AS products_live,
    (SELECT COUNT(*) FROM user_websites WHERE is_published = 1) AS storefronts_live`);
  return r!;
}

export type DayPoint = { d: string; orders: number; gmv: number };
/** Orders + GMV per day for the last `days` days (missing days filled with 0). */
export async function ordersByDay(days = 30): Promise<DayPoint[]> {
  const rows = await query<{ d: string; orders: number; gmv: number }>(
    `SELECT DATE(date_created) AS d, COUNT(*) AS orders,
            COALESCE(SUM(CASE WHEN status NOT IN (5,6) THEN total_amount END), 0) AS gmv
     FROM order_list WHERE date_created >= CURDATE() - INTERVAL ? DAY
     GROUP BY DATE(date_created)`,
    [days - 1],
  );
  const map = new Map(rows.map((r) => [String(r.d).slice(0, 10), r]));
  const out: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date();
    dt.setHours(12, 0, 0, 0);
    dt.setDate(dt.getDate() - i);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    const r = map.get(key);
    out.push({ d: key, orders: Number(r?.orders ?? 0), gmv: Number(r?.gmv ?? 0) });
  }
  return out;
}

export type WeekPoint = { label: string; entrepreneurs: number; customers: number };
/** Sign-ups per week for the last `weeks` weeks. */
export async function signupsByWeek(weeks = 12): Promise<WeekPoint[]> {
  const rows = await query<{ kind: "e" | "c"; d: string }>(
    `SELECT 'e' AS kind, registration_date AS d FROM eb_vendor_list WHERE registration_date >= CURDATE() - INTERVAL ? WEEK
     UNION ALL
     SELECT 'c' AS kind, date_created AS d FROM client_list WHERE delete_flag = 0 AND date_created >= CURDATE() - INTERVAL ? WEEK`,
    [weeks, weeks],
  );
  const now = Date.now();
  const buckets: WeekPoint[] = Array.from({ length: weeks }, (_, i) => {
    const start = new Date(now - (weeks - i) * 7 * 86_400_000);
    return { label: start.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), entrepreneurs: 0, customers: 0 };
  });
  for (const r of rows) {
    const t = new Date(String(r.d).replace(" ", "T")).getTime();
    const idx = weeks - 1 - Math.floor((now - t) / (7 * 86_400_000));
    if (idx < 0 || idx >= weeks) continue;
    if (r.kind === "e") buckets[idx]!.entrepreneurs++;
    else buckets[idx]!.customers++;
  }
  return buckets;
}

export type ActivityItem = { kind: "order" | "signup" | "document" | "message" | "lead"; title: string; detail: string; at: string; href: string };
/** Latest orders, sign-ups, documents, messages and leads merged into one feed (separate queries — the legacy
 *  tables mix collations, so a single UNION fails). */
export async function recentActivity(limit = 12): Promise<ActivityItem[]> {
  const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const [orders, signups, docs, msgs, leads] = await Promise.all([
    query<{ id: number; code: string; customer_name: string | null; total_amount: number; at: string }>(
      "SELECT id, code, customer_name, total_amount, date_created AS at FROM order_list ORDER BY date_created DESC LIMIT 6",
    ),
    query<{ id: number; name: string; business_name: string | null; at: string }>(
      "SELECT id, name, business_name, registration_date AS at FROM eb_vendor_list ORDER BY registration_date DESC LIMIT 4",
    ),
    query<{ type_name: string; business_name: string | null; at: string }>(
      `SELECT t.name AS type_name, e.business_name, r.submitted_at AS at
       FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id JOIN eb_vendor_list e ON e.id = r.user_id
       ORDER BY r.submitted_at DESC LIMIT 4`,
    ),
    query<{ user_id: number; name: string; body: string; at: string }>(
      `SELECT m.user_id, e.name, m.body, m.created_at AS at FROM eb_messages m JOIN eb_vendor_list e ON e.id = m.user_id
       WHERE m.sender = 'user' ORDER BY m.created_at DESC LIMIT 4`,
    ),
    query<{ name: string; company: string | null; interest: string; at: string }>("SELECT name, company, interest, created_at AS at FROM partner_leads ORDER BY created_at DESC LIMIT 4"),
  ]);
  const items: ActivityItem[] = [
    ...orders.map((o) => ({ kind: "order" as const, title: `Order ${o.code}`, detail: `${o.customer_name ?? "Guest"} · ${inr(o.total_amount)}`, at: o.at, href: `/admin/orders/${o.id}` })),
    ...signups.map((e) => ({ kind: "signup" as const, title: `${e.name} joined`, detail: e.business_name ?? "New entrepreneur", at: e.at, href: `/admin/entrepreneurs/${e.id}` })),
    ...docs.map((d) => ({ kind: "document" as const, title: `${d.type_name} submitted`, detail: d.business_name ?? "", at: d.at, href: "/admin/documents" })),
    ...msgs.map((m) => ({ kind: "message" as const, title: `Message from ${m.name}`, detail: m.body.slice(0, 90), at: m.at, href: `/admin/messages?u=${m.user_id}` })),
    ...leads.map((l) => ({ kind: "lead" as const, title: `Lead · ${l.interest.replace("_", " ")}`, detail: l.company ? `${l.name} · ${l.company}` : l.name, at: l.at, href: "/admin/leads" })),
  ];
  return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
}

export type TopStore = { id: number; business_name: string; profile_image: string | null; revenue: number; orders: number };
export async function topStores(limit = 5): Promise<TopStore[]> {
  return query<TopStore>(
    `SELECT e.id, e.business_name, e.profile_image,
            COALESCE(SUM(oi.total), 0) AS revenue, COUNT(DISTINCT o.id) AS orders
     FROM eb_vendor_list e
     JOIN product_list p ON p.eb_vendor_id = e.id
     JOIN order_items oi ON oi.product_id = p.id
     JOIN order_list o ON o.id = oi.order_id AND o.status NOT IN (5,6) AND o.date_created >= NOW() - INTERVAL 30 DAY
     GROUP BY e.id ORDER BY revenue DESC LIMIT ?`,
    [limit],
  );
}

/* ── Entrepreneurs ────────────────────────────────────────────────────────────────── */
export type EntrepreneurRow = {
  id: number;
  user_id: string;
  name: string;
  email: string;
  mobile: string;
  business_name: string | null;
  business_city: string | null;
  business_category: string | null;
  profile_image: string | null;
  subscription_plan: string;
  subscription_id: string | null;
  subscription_end_date: string | null;
  is_verified: number;
  is_active: number;
  is_featured: number;
  registration_date: string;
  slug: string | null;
  products: number;
  revenue: number;
};

export type EntrepreneurFilters = { q?: string; plan?: string; trial?: string; verified?: string; status?: string; page?: number };

function entrepreneurWhere(f: EntrepreneurFilters) {
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (f.q) {
    const s = `%${f.q}%`;
    w.push("(e.name LIKE ? OR e.email LIKE ? OR e.business_name LIKE ? OR e.user_id LIKE ? OR e.mobile LIKE ? OR e.business_city LIKE ?)");
    p.push(s, s, s, s, s, s);
  }
  if (f.plan) (w.push("COALESCE(e.sky_plan, e.subscription_plan) = ?"), p.push(f.plan));
  if (f.trial === "trial") w.push("e.subscription_id LIKE 'TRIAL%' AND e.subscription_end_date >= CURDATE()");
  if (f.trial === "expiring") w.push("e.subscription_end_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 14 DAY");
  if (f.trial === "expired") w.push("e.subscription_end_date < CURDATE()");
  if (f.trial === "paid") w.push("(e.subscription_id IS NULL OR e.subscription_id NOT LIKE 'TRIAL%')");
  if (f.verified === "1") w.push("e.is_verified = 1");
  if (f.verified === "0") w.push("e.is_verified = 0");
  if (f.status === "active") w.push("e.is_active = 1");
  if (f.status === "inactive") w.push("e.is_active = 0");
  return { sql: w.join(" AND "), params: p };
}

export async function listEntrepreneurs(f: EntrepreneurFilters): Promise<{ rows: EntrepreneurRow[]; total: number }> {
  const { sql, params } = entrepreneurWhere(f);
  const page = f.page ?? 1;
  const rows = await query<EntrepreneurRow>(
    `SELECT e.id, e.user_id, e.name, e.email, e.mobile, e.business_name, e.business_city, e.business_category, e.profile_image,
            COALESCE(e.sky_plan, e.subscription_plan) AS subscription_plan, e.subscription_id, e.subscription_end_date, e.is_verified, e.is_active, e.is_featured, e.registration_date,
            (SELECT w.subdomain FROM user_websites w WHERE w.user_id = e.id ORDER BY w.id LIMIT 1) AS slug,
            (SELECT COUNT(*) FROM product_list p WHERE p.eb_vendor_id = e.id AND p.delete_flag = 0) AS products,
            (SELECT COALESCE(SUM(oi.total), 0) FROM order_items oi
               JOIN product_list p ON p.id = oi.product_id
               JOIN order_list o ON o.id = oi.order_id
             WHERE p.eb_vendor_id = e.id AND o.status NOT IN (5,6)) AS revenue
     FROM eb_vendor_list e WHERE ${sql}
     ORDER BY e.registration_date DESC, e.id DESC LIMIT ? OFFSET ?`,
    [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  const t = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM eb_vendor_list e WHERE ${sql}`, params);
  return { rows, total: Number(t?.n ?? 0) };
}

export type EntrepreneurDetail = Record<string, unknown> & {
  id: number;
  user_id: string;
  name: string;
  email: string;
  mobile: string;
  google_id: string | null;
  profile_image: string | null;
  banner_image: string | null;
  business_name: string | null;
  business_type: string | null;
  business_category: string | null;
  business_subcategory: string | null;
  business_description: string | null;
  business_city: string | null;
  business_state: string | null;
  business_country: string | null;
  gstin: string | null;
  pan_number: string | null;
  subscription_plan: string;
  subscription_id: string | null;
  subscription_start_date: string | null;
  subscription_end_date: string | null;
  is_verified: number;
  is_active: number;
  is_featured: number;
  profile_completion_percentage: number;
  registration_date: string;
  last_login_at: string | null;
  website_url: string | null;
  instagram_url: string | null;
};

export async function getEntrepreneurDetail(id: number) {
  const e = await one<EntrepreneurDetail>("SELECT *, COALESCE(sky_plan, subscription_plan) AS subscription_plan FROM eb_vendor_list WHERE id = ?", [id]);
  if (!e) return null;
  const [site, products, orders, documents, modules, advisor, stats] = await Promise.all([
    one<{ subdomain: string; title: string; is_published: number; template: string | null; published_at: string | null }>(
      `SELECT w.subdomain, w.title, w.is_published, w.published_at, t.name AS template
       FROM user_websites w LEFT JOIN website_templates t ON t.id = w.template_id WHERE w.user_id = ? ORDER BY w.id LIMIT 1`,
      [id],
    ),
    query<{ id: number; name: string; price: string; stock: string; status: number; image_path: string; is_featured: number }>(
      "SELECT id, name, price, stock, status, image_path, is_featured FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0 ORDER BY date_created DESC",
      [id],
    ),
    query<{ id: number; code: string; customer_name: string | null; total: number; status: number; date_created: string }>(
      `SELECT o.id, o.code, o.customer_name, SUM(oi.total) AS total, o.status, o.date_created
       FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id
       WHERE p.eb_vendor_id = ? GROUP BY o.id ORDER BY o.date_created DESC LIMIT 12`,
      [id],
    ),
    query<{ id: number; name: string; status: string; registration_number: string | null; submitted_at: string; notes: string | null }>(
      `SELECT r.id, t.name, r.status, r.registration_number, r.submitted_at, r.notes
       FROM user_registrations r JOIN registration_types t ON t.id = r.registration_type_id WHERE r.user_id = ? ORDER BY r.submitted_at DESC`,
      [id],
    ),
    query<{ id: number; name: string; category: string | null }>(
      `SELECT m.id, m.name, m.category FROM user_modules um JOIN business_modules m ON m.id = um.module_id WHERE um.user_id = ? AND um.is_active = 1`,
      [id],
    ),
    one<{ name: string; email: string; specialization: string | null }>(
      `SELECT a.name, a.email, a.specialization FROM user_advisors ua JOIN operations_advisors a ON a.id = ua.advisor_id
       WHERE ua.user_id = ? ORDER BY ua.is_primary DESC LIMIT 1`,
      [id],
    ),
    one<{ revenue: number; orders: number; meetings: number; messages: number; ideas: number; suppliers: number }>(
      `SELECT
         (SELECT COALESCE(SUM(oi.total),0) FROM order_items oi JOIN product_list p ON p.id = oi.product_id JOIN order_list o ON o.id = oi.order_id WHERE p.eb_vendor_id = ? AND o.status NOT IN (5,6)) AS revenue,
         (SELECT COUNT(DISTINCT oi.order_id) FROM order_items oi JOIN product_list p ON p.id = oi.product_id WHERE p.eb_vendor_id = ?) AS orders,
         (SELECT COUNT(*) FROM eb_meetings WHERE user_id = ?) AS meetings,
         (SELECT COUNT(*) FROM eb_messages WHERE user_id = ?) AS messages,
         (SELECT COUNT(*) FROM eb_ideas WHERE user_id = ?) AS ideas,
         (SELECT COUNT(*) FROM eb_suppliers WHERE user_id = ?) AS suppliers`,
      [id, id, id, id, id, id],
    ),
  ]);
  return { e, site, products, orders, documents, modules, advisor, stats: stats! };
}

/* ── Documents ────────────────────────────────────────────────────────────────────── */
export type DocumentRow = {
  id: number;
  user_id: number;
  type_name: string;
  code: string;
  price: number;
  registration_number: string | null;
  document_path: string | null;
  status: "pending" | "approved" | "rejected" | "completed";
  submitted_at: string;
  approved_at: string | null;
  notes: string | null;
  name: string;
  business_name: string | null;
  email: string;
};
export async function listDocuments(status?: string): Promise<DocumentRow[]> {
  const w = status ? "WHERE r.status = ?" : "";
  return query<DocumentRow>(
    `SELECT r.id, r.user_id, t.name AS type_name, t.code, t.price, r.registration_number, r.document_path, r.status, r.submitted_at, r.approved_at, r.notes,
            e.name, e.business_name, e.email
     FROM user_registrations r
     JOIN registration_types t ON t.id = r.registration_type_id
     JOIN eb_vendor_list e ON e.id = r.user_id
     ${w}
     ORDER BY FIELD(r.status, 'pending', 'approved', 'completed', 'rejected'), r.submitted_at DESC`,
    status ? [status] : [],
  );
}
export async function documentCounts() {
  const rows = await query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM user_registrations GROUP BY status");
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
}

/* ── Products ─────────────────────────────────────────────────────────────────────── */
export type AdminProduct = {
  id: number;
  name: string;
  sku: string;
  price: string;
  reg_price: string;
  stock: string;
  image_path: string;
  status: number;
  is_featured: number;
  is_trending: number;
  is_spotlight: number;
  total_views: number;
  category_name: string | null;
  eb_vendor_id: number | null;
  seller_name: string;
  date_created: string;
};
export type ProductAdminFilters = { q?: string; category?: number; source?: string; status?: string; flag?: string; page?: number };

export async function listAdminProducts(f: ProductAdminFilters): Promise<{ rows: AdminProduct[]; total: number }> {
  const w = ["p.delete_flag = 0"];
  const params: unknown[] = [];
  if (f.q) {
    const s = `%${f.q}%`;
    w.push("(p.name LIKE ? OR p.sku LIKE ? OR p.tags LIKE ? OR e.business_name LIKE ?)");
    params.push(s, s, s, s);
  }
  if (f.category) (w.push("p.category_id = ?"), params.push(f.category));
  if (f.source === "house") w.push("p.eb_vendor_id IS NULL");
  if (f.source === "entrepreneur") w.push("p.eb_vendor_id IS NOT NULL");
  if (f.status === "live") w.push("p.status = 1");
  if (f.status === "hidden") w.push("p.status = 0");
  if (f.flag && ["is_featured", "is_trending", "is_spotlight"].includes(f.flag)) w.push(`p.${f.flag} = 1`);
  const where = w.join(" AND ");
  const page = f.page ?? 1;
  const rows = await query<AdminProduct>(
    `SELECT p.id, p.name, p.sku, p.price, p.reg_price, p.stock, p.image_path, p.status, p.is_featured, p.is_trending, p.is_spotlight,
            p.total_views, c.name AS category_name, p.eb_vendor_id, COALESCE(e.business_name, 'Sky Brand Official') AS seller_name, p.date_created
     FROM product_list p
     LEFT JOIN category_list c ON c.id = p.category_id
     LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
     WHERE ${where}
     ORDER BY p.date_created DESC, p.id DESC LIMIT ? OFFSET ?`,
    [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  const t = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM product_list p LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id WHERE ${where}`,
    params,
  );
  return { rows, total: Number(t?.n ?? 0) };
}

/* ── Orders ───────────────────────────────────────────────────────────────────────── */
export type AdminOrder = {
  id: number;
  code: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_mobile: string | null;
  total_amount: number;
  payment_method: string | null;
  payment_status: string | null;
  status: number;
  source: string;
  store_name: string | null;
  items: number;
  date_created: string;
};
export type OrderAdminFilters = { q?: string; status?: string; source?: string; page?: number };

export async function listAdminOrders(f: OrderAdminFilters): Promise<{ rows: AdminOrder[]; total: number }> {
  const w = ["1=1"];
  const params: unknown[] = [];
  if (f.q) {
    const s = `%${f.q}%`;
    w.push("(o.code LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ? OR o.customer_mobile LIKE ? OR o.tracking_id LIKE ?)");
    params.push(s, s, s, s, s);
  }
  if (f.status !== undefined && f.status !== "" && /^\d$/.test(f.status)) (w.push("o.status = ?"), params.push(Number(f.status)));
  if (f.source === "storefront") w.push("o.source_user_id IS NOT NULL");
  if (f.source === "marketplace") w.push("o.source_user_id IS NULL");
  const where = w.join(" AND ");
  const page = f.page ?? 1;
  const rows = await query<AdminOrder>(
    `SELECT o.id, o.code, o.customer_name, o.customer_email, o.customer_mobile, o.total_amount, o.payment_method, o.payment_status,
            o.status, o.source, e.business_name AS store_name, o.date_created,
            (SELECT COALESCE(SUM(quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS items
     FROM order_list o
     LEFT JOIN eb_vendor_list e ON e.id = o.source_user_id
     WHERE ${where}
     ORDER BY o.date_created DESC, o.id DESC LIMIT ? OFFSET ?`,
    [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  const t = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM order_list o WHERE ${where}`, params);
  return { rows, total: Number(t?.n ?? 0) };
}

export async function orderStatusCounts() {
  const rows = await query<{ status: number; n: number }>("SELECT status, COUNT(*) AS n FROM order_list GROUP BY status");
  return Object.fromEntries(rows.map((r) => [String(r.status), Number(r.n)])) as Record<string, number>;
}

export async function getAdminOrder(id: number) {
  const o = await one<
    AdminOrder & {
      delivery_address: string;
      recipient_name: string | null;
      recipient_phone: string | null;
      tracking_id: string | null;
      notes: string | null;
      client_id: number | null;
      source_user_id: number | null;
      transaction_id: string | null;
    }
  >(
    `SELECT o.*, e.business_name AS store_name, 0 AS items FROM order_list o LEFT JOIN eb_vendor_list e ON e.id = o.source_user_id WHERE o.id = ?`,
    [id],
  );
  if (!o) return null;
  const [items, log] = await Promise.all([
    query<{ id: number; product_id: number; product_name: string; quantity: number; price: number; total: number; image_path: string | null; seller: string }>(
      `SELECT oi.id, oi.product_id, oi.product_name, oi.quantity, oi.price, oi.total, p.image_path,
              COALESCE(e.business_name, 'Sky Brand Official') AS seller
       FROM order_items oi LEFT JOIN product_list p ON p.id = oi.product_id LEFT JOIN eb_vendor_list e ON e.id = p.eb_vendor_id
       WHERE oi.order_id = ? ORDER BY oi.id`,
      [id],
    ),
    query<{ id: number; status: string; notes: string | null; date_created: string; staff: string | null }>(
      `SELECT l.id, l.status, l.notes, l.date_created, CONCAT(u.firstname, ' ', u.lastname) AS staff
       FROM order_status_log l LEFT JOIN users u ON u.id = l.created_by WHERE l.order_id = ? ORDER BY l.date_created DESC, l.id DESC`,
      [id],
    ),
  ]);
  return { o, items, log };
}

/* ── Content ──────────────────────────────────────────────────────────────────────── */
export type BannerRow = {
  id: number;
  zone: string;
  image_path: string;
  eyebrow: string | null;
  title: string;
  subtitle: string | null;
  price: number | null;
  old_price: number | null;
  link: string;
  sort_order: number;
  status: number;
};
export async function listAllBanners(): Promise<BannerRow[]> {
  return query<BannerRow>(
    "SELECT id, zone, image_path, eyebrow, title, subtitle, price, old_price, link, sort_order, status FROM banners ORDER BY FIELD(zone, 'hero', 'spotlight', 'advert'), status DESC, sort_order, id",
  );
}

export type CategoryAdmin = { id: number; name: string; description: string; image: string | null; status: number; sort_order: number; products: number };
export async function listMarketplaceCategories(): Promise<CategoryAdmin[]> {
  return query<CategoryAdmin>(
    `SELECT c.id, c.name, c.description, c.image, c.status, c.sort_order,
            (SELECT COUNT(*) FROM product_list p WHERE p.category_id = c.id AND p.delete_flag = 0) AS products
     FROM category_list c WHERE c.eb_vendor_id IS NULL AND c.delete_flag = 0 ORDER BY c.sort_order, c.name`,
  );
}

export type ModuleAdmin = { id: number; module_key: string; name: string; description: string | null; category: string | null; tags: string | null; is_active: number; is_featured: number; users: number };
export async function listModules(q?: string, category?: string): Promise<ModuleAdmin[]> {
  const w = ["1=1"];
  const p: unknown[] = [];
  if (q) {
    const s = `%${q}%`;
    w.push("(m.name LIKE ? OR m.module_key LIKE ? OR m.tags LIKE ?)");
    p.push(s, s, s);
  }
  if (category) (w.push("m.category = ?"), p.push(category));
  return query<ModuleAdmin>(
    `SELECT m.id, m.module_key, m.name, m.description, m.category, m.tags, m.is_active, m.is_featured,
            (SELECT COUNT(*) FROM user_modules um WHERE um.module_id = m.id AND um.is_active = 1) AS users
     FROM business_modules m WHERE ${w.join(" AND ")} ORDER BY m.display_order, m.id`,
    p,
  );
}
export async function moduleCategories(): Promise<string[]> {
  const rows = await query<{ category: string }>("SELECT DISTINCT category FROM business_modules WHERE category IS NOT NULL ORDER BY category");
  return rows.map((r) => r.category);
}

export type PlanRow = {
  id: number;
  plan_id: string;
  plan_name: string;
  plan_type: string;
  plan_duration_months: number;
  plan_price: number;
  plan_features: string | null;
  is_active: number;
  subscribers: number;
  // sky_plan_details (NULL = not shown on /you or in Engine → Billing)
  on_site: number;
  tagline: string | null;
  free_months: number | null;
  badge: string | null;
  is_featured: number | null;
  contact_only: number | null;
  sort_order: number | null;
};
export async function listPlans(): Promise<PlanRow[]> {
  return query<PlanRow>(
    `SELECT s.id, s.plan_id, s.plan_name, s.plan_type, s.plan_duration_months, s.plan_price, s.plan_features, s.is_active,
            (SELECT COUNT(*) FROM eb_vendor_list e WHERE COALESCE(e.sky_plan, e.subscription_plan) = s.plan_id AND s.plan_type = 'eb_vendor') AS subscribers,
            (d.plan_id IS NOT NULL) AS on_site, d.tagline, d.free_months, d.badge, d.is_featured, d.contact_only, d.sort_order
     FROM subscription_plans s LEFT JOIN sky_plan_details d ON d.plan_id = s.plan_id
     ORDER BY s.plan_type, (d.plan_id IS NULL), d.sort_order, s.plan_price`,
  );
}

export type MeetingRow = {
  id: number;
  user_id: number;
  name: string;
  business_name: string | null;
  advisor_id: number | null;
  advisor: string | null;
  mode: string;
  topic: string;
  notes: string | null;
  scheduled_at: string;
  status: string;
};
export async function listMeetings(status?: string): Promise<MeetingRow[]> {
  return query<MeetingRow>(
    `SELECT m.id, m.user_id, e.name, e.business_name, m.advisor_id, a.name AS advisor, m.mode, m.topic, m.notes, m.scheduled_at, m.status
     FROM eb_meetings m JOIN eb_vendor_list e ON e.id = m.user_id LEFT JOIN operations_advisors a ON a.id = m.advisor_id
     ${status ? "WHERE m.status = ?" : ""}
     ORDER BY FIELD(m.status, 'requested', 'confirmed', 'done', 'cancelled'), m.scheduled_at ASC`,
    status ? [status] : [],
  );
}
export async function listAdvisors() {
  return query<{ id: number; name: string; specialization: string | null; clients: number }>(
    `SELECT a.id, a.name, a.specialization, (SELECT COUNT(*) FROM user_advisors ua WHERE ua.advisor_id = a.id) AS clients
     FROM operations_advisors a WHERE a.is_active = 1 ORDER BY a.name`,
  );
}

export type Conversation = { user_id: number; name: string; business_name: string | null; profile_image: string | null; last_body: string; last_sender: string; last_at: string; unread: number };
export async function listConversations(): Promise<Conversation[]> {
  return query<Conversation>(
    `SELECT e.id AS user_id, e.name, e.business_name, e.profile_image,
            (SELECT m2.body FROM eb_messages m2 WHERE m2.user_id = e.id ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1) AS last_body,
            (SELECT m2.sender FROM eb_messages m2 WHERE m2.user_id = e.id ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1) AS last_sender,
            MAX(m.created_at) AS last_at,
            SUM(CASE WHEN m.sender = 'user' AND m.read_at IS NULL THEN 1 ELSE 0 END) AS unread
     FROM eb_messages m JOIN eb_vendor_list e ON e.id = m.user_id
     GROUP BY e.id ORDER BY unread DESC, last_at DESC`,
  );
}
export async function getThread(userId: number) {
  // staff_id is not shown: seeds/wizard store an operations_advisors.id there, admin replies store users.id.
  return query<{ id: number; sender: "user" | "team"; body: string; created_at: string; read_at: string | null }>(
    `SELECT m.id, m.sender, m.body, m.created_at, m.read_at
     FROM eb_messages m
     WHERE m.user_id = ? ORDER BY m.created_at ASC, m.id ASC`,
    [userId],
  );
}

export type LeadRow = { id: number; name: string; email: string; phone: string | null; company: string | null; interest: string; message: string | null; status: string; created_at: string };
export async function listLeads(f: { interest?: string; status?: string; q?: string }): Promise<LeadRow[]> {
  const w = ["1=1"];
  const p: unknown[] = [];
  if (f.interest) (w.push("interest = ?"), p.push(f.interest));
  if (f.status) (w.push("status = ?"), p.push(f.status));
  if (f.q) {
    const s = `%${f.q}%`;
    w.push("(name LIKE ? OR email LIKE ? OR company LIKE ? OR message LIKE ?)");
    p.push(s, s, s, s);
  }
  return query<LeadRow>(`SELECT * FROM partner_leads WHERE ${w.join(" AND ")} ORDER BY FIELD(status, 'new', 'contacted', 'closed'), created_at DESC LIMIT 200`, p);
}

export type TutorialRow = {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  category: string;
  level: string;
  duration_min: number;
  video_url: string | null;
  thumbnail: string | null;
  body: string | null;
  sort_order: number;
  status: number;
};
export async function listTutorials(): Promise<TutorialRow[]> {
  return query<TutorialRow>("SELECT id, slug, title, summary, category, level, duration_min, video_url, thumbnail, body, sort_order, status FROM tutorials ORDER BY sort_order, id");
}

export async function listAllSettings() {
  return query<{ id: number; key: string; value: string | null; date_updated: string | null }>("SELECT id, `key`, `value`, date_updated FROM settings ORDER BY `key`");
}

export async function listSubscribers(page: number) {
  const rows = await query<{ id: number; email: string; status: number; subscribed_at: string }>(
    "SELECT id, email, status, subscribed_at FROM newsletter_subscribers ORDER BY subscribed_at DESC, id DESC LIMIT ? OFFSET ?",
    [PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  const t = await one<{ n: number; active: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(status = 1), 0) AS active FROM newsletter_subscribers");
  return { rows, total: Number(t?.n ?? 0), active: Number(t?.active ?? 0) };
}

export async function listCategoryOptions() {
  return query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE eb_vendor_id IS NULL AND delete_flag = 0 ORDER BY sort_order, name");
}
